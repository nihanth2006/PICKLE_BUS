import { supabase } from '@/lib/supabase';
import {
  isUuid,
  mergeConversationWithResolvedManufacturer,
  resolveManufacturerDisplayName,
} from './newBusinessChatIdentity';
import {
  ActiveManufacturerContext,
  newOpenRequestService,
  resolveManufacturerDirectory,
} from './newOpenRequestService';

export interface BusinessChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'supplier' | 'manufacturer';
  text: string;
  timestamp: string;
  createdAtIso?: string;
}

export interface BusinessConversation {
  id: string;
  manufacturerUserId: string;
  manufacturerName: string;
  supplierUserId: string;
  supplierName: string;
  requestId: string;
  ingredientName: string;
  requiredQuantity: number;
  unit: string;
  deliveryLocation: string;
  ingredientListingId?: string;
  requirementId?: string;
  desiredPurchaseDate?: string;
  desiredDeliveryDate?: string;
  godownName?: string;
  supplierCity?: string;
  supplierState?: string;
  lastMessage?: string;
  updatedAt: string;
}

export interface HubConversationInput {
  ingredientListingId?: string;
  requirementId?: string;
  requestId?: string;
  supplierUserId?: string;
  manufacturerUserId?: string;
  ingredientName?: string;
  requiredQuantity?: number;
  unit?: string;
  deliveryLocation?: string;
  desiredPurchaseDate?: string;
  desiredDeliveryDate?: string;
  godownName?: string;
  supplierCity?: string;
  supplierState?: string;
}

const CONV_KEY = 'picklepro_new_business_conversations_v2';
const MSG_KEY = 'picklepro_new_business_messages_v2';

class NewBusinessChatService {
  private async getAuthenticatedSession(): Promise<{ userId: string; token: string } | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      const userId = data?.session?.user?.id;
      if (token && userId && isUuid(userId)) {
        return { userId, token };
      }
    } catch {
      // Fall through to demo-only guest handling
    }
    return null;
  }

  private getLocalConversations(): BusinessConversation[] {
    try {
      const raw = localStorage.getItem(CONV_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [
      {
        id: 'conv-demo-1',
        manufacturerUserId: 'demo-manufacturer',
        manufacturerName: 'Sri Lakshmi Foods',
        supplierUserId: 'supplier-user-1',
        supplierName: 'GreenHarvest FPO',
        requestId: 'req-demo-1',
        ingredientName: 'Raw Green Mango (Totapuri)',
        requiredQuantity: 1500,
        unit: 'kg',
        deliveryLocation: 'Jeedimetla Plant, Hyderabad',
        lastMessage: 'Hello, we can supply 500 kg as requested.',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'conv-demo-2',
        manufacturerUserId: 'demo-manufacturer',
        manufacturerName: 'Sri Lakshmi Foods',
        supplierUserId: 'supplier-user-2',
        supplierName: 'Andhra Organic Farms',
        requestId: 'req-demo-2',
        ingredientName: 'Cold-Pressed Groundnut Oil',
        requiredQuantity: 800,
        unit: 'litres',
        deliveryLocation: 'Jeedimetla Plant, Hyderabad',
        lastMessage: 'Please share your quotation details.',
        updatedAt: new Date(Date.now() - 1800000).toISOString(),
      },
    ];
  }

  private saveLocalConversations(convs: BusinessConversation[]) {
    try {
      localStorage.setItem(CONV_KEY, JSON.stringify(convs));
    } catch {}
  }

  private upsertLocalConversation(conv: BusinessConversation) {
    const convs = this.getLocalConversations();
    const idx = convs.findIndex((c) => c.id === conv.id);
    if (idx >= 0) {
      convs[idx] = conv;
    } else {
      convs.push(conv);
    }
    this.saveLocalConversations(convs);
  }

  private getLocalMessages(): BusinessChatMessage[] {
    try {
      const raw = localStorage.getItem(MSG_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [
      {
        id: 'msg-demo-1',
        conversationId: 'conv-demo-1',
        senderId: 'supplier-user-1',
        senderRole: 'supplier',
        text: 'Hello, we can supply 500 kg of raw green mangoes by April 15.',
        timestamp: new Date(Date.now() - 3600000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      {
        id: 'msg-demo-2',
        conversationId: 'conv-demo-1',
        senderId: 'demo-manufacturer',
        senderRole: 'manufacturer',
        text: 'Wonderful. Please ensure they are fresh and firm grade.',
        timestamp: new Date(Date.now() - 1800000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  }

  private saveLocalMessage(msg: BusinessChatMessage) {
    try {
      const all = this.getLocalMessages();
      all.push(msg);
      localStorage.setItem(MSG_KEY, JSON.stringify(all));
    } catch {}
  }

  async getOrCreateHubConversation(
    input: HubConversationInput
  ): Promise<{ ok: boolean; conversation?: BusinessConversation; forbidden?: boolean; error?: string }> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return {
        ok: false,
        error: 'Please sign in with an active Supabase Manufacturer or Supplier account to message.',
      };
    }

    try {
      const resp = await fetch('/api/business-chat/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || !payload?.conversation) {
        return {
          ok: false,
          forbidden: resp.status === 403,
          error: payload?.error || `Unable to open private conversation (${resp.status}).`,
        };
      }
      return { ok: true, conversation: payload.conversation };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to open business conversation.' };
    }
  }

  async getOrCreateConversation(
    requestId: string,
    supplierUserId: string = 'supplier-user-1',
    manufacturerUserId: string = 'demo-manufacturer',
    supplierName: string = 'GreenHarvest FPO',
    activeManufacturerContext?: ActiveManufacturerContext,
    hubInput?: HubConversationInput
  ): Promise<{ ok: boolean; conversation?: BusinessConversation; forbidden?: boolean; error?: string }> {
    const session = await this.getAuthenticatedSession();
    if (session) {
      // Strictly route authenticated users through participant-enforced server API
      const requests = requestId && !hubInput?.ingredientListingId
        ? await newOpenRequestService.getMyRequests('all', activeManufacturerContext).catch(() => [])
        : [];
      const req = requests.find((r) => r.id === requestId);

      const resolvedMfgId =
        hubInput?.manufacturerUserId ||
        req?.manufacturerUserId ||
        (isUuid(manufacturerUserId) ? manufacturerUserId : '');
      const resolvedSupId =
        hubInput?.supplierUserId ||
        (isUuid(supplierUserId) ? supplierUserId : '');

      return this.getOrCreateHubConversation({
        requestId,
        ingredientListingId: hubInput?.ingredientListingId,
        requirementId: hubInput?.requirementId,
        supplierUserId: resolvedSupId || undefined,
        manufacturerUserId: resolvedMfgId || undefined,
        ingredientName: hubInput?.ingredientName || req?.ingredientName || 'Raw Ingredient',
        requiredQuantity: hubInput?.requiredQuantity ?? req?.requiredQuantity ?? 0,
        unit: hubInput?.unit || req?.unit || 'kg',
        deliveryLocation: hubInput?.deliveryLocation || req?.deliveryLocation || '',
        desiredPurchaseDate: hubInput?.desiredPurchaseDate,
        desiredDeliveryDate: hubInput?.desiredDeliveryDate,
        godownName: hubInput?.godownName,
        supplierCity: hubInput?.supplierCity,
        supplierState: hubInput?.supplierState,
      });
    }

    // Unauthenticated guest/demo mode ONLY
    try {
      const requests = await newOpenRequestService.getMyRequests('all', activeManufacturerContext);
      const req = requests.find((r) => r.id === requestId);
      const ingredientName = hubInput?.ingredientName || req?.ingredientName || 'Raw Ingredient';
      const requiredQuantity = hubInput?.requiredQuantity || req?.requiredQuantity || 500;
      const unit = hubInput?.unit || req?.unit || 'kg';
      const deliveryLocation = hubInput?.deliveryLocation || req?.deliveryLocation || 'Hyderabad Plant';

      const convs = this.getLocalConversations();
      let existing = convs.find(
        (c) => c.requestId === requestId && c.supplierUserId === supplierUserId
      );

      const mfgId =
        req?.manufacturerUserId ||
        existing?.manufacturerUserId ||
        manufacturerUserId;

      const directory = await resolveManufacturerDirectory(
        [mfgId],
        activeManufacturerContext
      );
      const resolvedMfgName = resolveManufacturerDisplayName({
        manufacturerUserId: mfgId,
        profileCompanyName: directory[mfgId]?.companyName,
        profileFullName: directory[mfgId]?.fullName,
        activeProfileUserId: activeManufacturerContext?.userId,
        activeProfileCompanyName: activeManufacturerContext?.companyName,
        requestManufacturerName: req?.manufacturerName,
        existingConversationName: existing?.manufacturerName,
      });

      if (!existing) {
        existing = {
          id: `conv-${requestId}-${supplierUserId}`,
          manufacturerUserId: mfgId,
          manufacturerName: resolvedMfgName,
          supplierUserId,
          supplierName,
          requestId,
          ingredientName,
          requiredQuantity,
          unit,
          deliveryLocation,
          lastMessage: 'Conversation initialized.',
          updatedAt: new Date().toISOString(),
        };
        this.upsertLocalConversation(existing);
      } else {
        const merged = mergeConversationWithResolvedManufacturer(existing, resolvedMfgName);
        existing = merged.conversation;
        this.upsertLocalConversation(existing);
      }

      return { ok: true, conversation: existing };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to get or create conversation' };
    }
  }

  async getManufacturerConversations(
    manufacturerUserId: string = 'demo-manufacturer',
    activeManufacturerContext?: ActiveManufacturerContext
  ): Promise<BusinessConversation[]> {
    const session = await this.getAuthenticatedSession();
    if (session) {
      try {
        const resp = await fetch('/api/business-chat/conversations?role=manufacturer', {
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (resp.ok) {
          const payload = await resp.json();
          if (Array.isArray(payload?.conversations)) {
            return payload.conversations;
          }
        }
      } catch {
        // Never leak demo/localStorage rows to an authenticated UUID session
      }
      return [];
    }

    const local = this.getLocalConversations();
    const directory = await resolveManufacturerDirectory(
      local.map((c) => c.manufacturerUserId),
      activeManufacturerContext
    );

    const resolvedList = local.map((c) => {
      const resolvedName = resolveManufacturerDisplayName({
        manufacturerUserId: c.manufacturerUserId,
        profileCompanyName: directory[c.manufacturerUserId]?.companyName,
        profileFullName: directory[c.manufacturerUserId]?.fullName,
        activeProfileUserId: activeManufacturerContext?.userId,
        activeProfileCompanyName: activeManufacturerContext?.companyName,
        existingConversationName: c.manufacturerName,
      });
      return mergeConversationWithResolvedManufacturer(c, resolvedName).conversation;
    });

    return resolvedList
      .filter((c) =>
        isUuid(manufacturerUserId) ? c.manufacturerUserId === manufacturerUserId : true
      )
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  }

  async getSupplierConversations(
    supplierUserId: string = 'supplier-user-1',
    activeManufacturerContext?: ActiveManufacturerContext
  ): Promise<BusinessConversation[]> {
    const session = await this.getAuthenticatedSession();
    if (session) {
      try {
        const resp = await fetch('/api/business-chat/conversations?role=supplier', {
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (resp.ok) {
          const payload = await resp.json();
          if (Array.isArray(payload?.conversations)) {
            return payload.conversations;
          }
        }
      } catch {
        // Never leak other supplier or demo rows to authenticated supplier session
      }
      return [];
    }

    const local = this.getLocalConversations();
    return local
      .filter((c) => c.supplierUserId === supplierUserId || c.supplierUserId.includes('supplier'))
      .map((c) => {
        const resolvedName = resolveManufacturerDisplayName({
          manufacturerUserId: c.manufacturerUserId,
          activeProfileUserId: activeManufacturerContext?.userId,
          activeProfileCompanyName: activeManufacturerContext?.companyName,
          existingConversationName: c.manufacturerName,
        });
        return mergeConversationWithResolvedManufacturer(c, resolvedName).conversation;
      })
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  }

  async getMessagesStrict(conversationId: string): Promise<{
    ok: boolean;
    messages: BusinessChatMessage[];
    conversation?: BusinessConversation;
    forbidden?: boolean;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (session) {
      try {
        const resp = await fetch(
          `/api/business-chat/messages?conversationId=${encodeURIComponent(conversationId)}`,
          {
            headers: { Authorization: `Bearer ${session.token}` },
          }
        );
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok || !payload?.ok) {
          return {
            ok: false,
            messages: [],
            forbidden: resp.status === 403,
            error: payload?.error || `Access denied (${resp.status})`,
          };
        }
        return {
          ok: true,
          messages: Array.isArray(payload.messages) ? payload.messages : [],
          conversation: payload.conversation,
        };
      } catch (err: any) {
        return { ok: false, messages: [], error: err?.message || 'Unable to fetch messages.' };
      }
    }

    const local = this.getLocalMessages().filter((m) => m.conversationId === conversationId);
    return { ok: true, messages: local };
  }

  async getMessages(conversationId: string): Promise<BusinessChatMessage[]> {
    const res = await this.getMessagesStrict(conversationId);
    return res.messages;
  }

  async sendMessage(
    conversationId: string,
    senderId: string,
    senderRole: 'supplier' | 'manufacturer',
    text: string
  ): Promise<BusinessChatMessage> {
    const trimmed = text.trim();
    const session = await this.getAuthenticatedSession();

    if (session) {
      const resp = await fetch('/api/business-chat/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ conversationId, text: trimmed }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || !payload?.message) {
        throw new Error(payload?.error || `Message delivery failed (${resp.status}).`);
      }
      return payload.message as BusinessChatMessage;
    }

    const nowIso = new Date().toISOString();
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMsg: BusinessChatMessage = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      conversationId,
      senderId,
      senderRole,
      text: trimmed,
      timestamp: timeStr,
      createdAtIso: nowIso,
    };

    this.saveLocalMessage(newMsg);

    const localConvs = this.getLocalConversations();
    const convIdx = localConvs.findIndex((c) => c.id === conversationId);
    if (convIdx >= 0) {
      localConvs[convIdx] = {
        ...localConvs[convIdx],
        lastMessage: newMsg.text,
        updatedAt: nowIso,
      };
      this.saveLocalConversations(localConvs);
    }

    return newMsg;
  }
}

export const newBusinessChatService = new NewBusinessChatService();
