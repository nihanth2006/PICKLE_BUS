import { resolveManufacturerDisplayName } from './newBusinessChatIdentity';
import {
  ActiveManufacturerContext,
  newOpenRequestService,
  resolveManufacturerDirectory,
} from './newOpenRequestService';

export interface DirectChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'supplier' | 'manufacturer';
  text: string;
  timestamp: string;
}

export interface DirectConversation {
  id: string;
  manufacturerUserId: string;
  manufacturerName: string;
  supplierUserId: string;
  requestId: string;
  ingredientName: string;
  requiredQuantity: number;
  unit: string;
  deliveryLocation: string;
  updatedAt: string;
}

const CONV_KEY = 'picklepro_direct_conversations_v1';
const MSG_KEY = 'picklepro_direct_messages_v1';

class NewManufacturerChatService {
  async getOrCreateConversation(
    requestId: string,
    supplierUserId: string = 'supplier-user-1',
    activeManufacturerContext?: ActiveManufacturerContext
  ): Promise<{ ok: boolean; conversation?: DirectConversation; error?: string }> {
    try {
      const requests = await newOpenRequestService.getMyRequests('all', activeManufacturerContext);
      const req = requests.find((r) => r.id === requestId);
      if (!req) {
        return { ok: false, error: 'Request not found.' };
      }

      const manufacturerUserId = req.manufacturerUserId || 'demo-manufacturer';
      const directory = await resolveManufacturerDirectory(
        [manufacturerUserId],
        activeManufacturerContext
      );
      const manufacturerName = resolveManufacturerDisplayName({
        manufacturerUserId,
        profileCompanyName: directory[manufacturerUserId]?.companyName,
        profileFullName: directory[manufacturerUserId]?.fullName,
        activeProfileUserId: activeManufacturerContext?.userId,
        activeProfileCompanyName: activeManufacturerContext?.companyName,
        requestManufacturerName: req.manufacturerName,
      });

      const convs = this.getLocalConversations();
      let existing = convs.find(
        (c) => c.manufacturerUserId === manufacturerUserId && c.supplierUserId === supplierUserId
      );

      if (!existing) {
        existing = {
          id: `conv-${manufacturerUserId}-${supplierUserId}`,
          manufacturerUserId,
          manufacturerName,
          supplierUserId,
          requestId: req.id,
          ingredientName: req.ingredientName,
          requiredQuantity: req.requiredQuantity,
          unit: req.unit,
          deliveryLocation: req.deliveryLocation,
          updatedAt: new Date().toISOString(),
        };
        convs.push(existing);
        this.saveLocalConversations(convs);
      } else {
        existing.requestId = req.id;
        existing.ingredientName = req.ingredientName;
        existing.requiredQuantity = req.requiredQuantity;
        existing.unit = req.unit;
        existing.deliveryLocation = req.deliveryLocation;
        existing.manufacturerName = manufacturerName;
        this.saveLocalConversations(convs);
      }

      return { ok: true, conversation: existing };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to initialize conversation' };
    }
  }

  getLocalConversations(): DirectConversation[] {
    try {
      const raw = localStorage.getItem(CONV_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  saveLocalConversations(convs: DirectConversation[]) {
    try {
      localStorage.setItem(CONV_KEY, JSON.stringify(convs));
    } catch {}
  }

  getMessages(conversationId: string): DirectChatMessage[] {
    try {
      const raw = localStorage.getItem(MSG_KEY);
      if (raw) {
        const all: DirectChatMessage[] = JSON.parse(raw);
        const filtered = all.filter((m) => m.conversationId === conversationId);
        if (filtered.length > 0) {
          return filtered.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        }
      }
    } catch {}

    const defaultMsg: DirectChatMessage = {
      id: 'msg-demo-' + conversationId,
      conversationId,
      senderId: 'manufacturer',
      senderRole: 'manufacturer',
      text: 'Hello Supplier! We received your inquiry regarding our open ingredient requirement. Please let us know your dispatch timeline and sample terms.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    try {
      const raw = localStorage.getItem(MSG_KEY);
      const all: DirectChatMessage[] = raw ? JSON.parse(raw) : [];
      all.push(defaultMsg);
      localStorage.setItem(MSG_KEY, JSON.stringify(all));
    } catch {}

    return [defaultMsg];
  }

  sendMessage(conversationId: string, senderId: string, senderRole: 'supplier' | 'manufacturer', text: string): DirectChatMessage {
    const newMsg: DirectChatMessage = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      conversationId,
      senderId,
      senderRole,
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    try {
      const raw = localStorage.getItem(MSG_KEY);
      const all: DirectChatMessage[] = raw ? JSON.parse(raw) : [];
      all.push(newMsg);
      localStorage.setItem(MSG_KEY, JSON.stringify(all));
    } catch {}

    return newMsg;
  }
}

export const newManufacturerChatService = new NewManufacturerChatService();
