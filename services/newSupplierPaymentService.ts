import { invokeRazorpayEdgeFunction } from './newPaymentApiClient';
import { openRazorpayMobileCheckout } from './newRazorpayMobileSdk';
import type { BusinessChatMessage } from './newBusinessChatService';
import type {
  EligibleOrderForPayment,
  SupplierPaymentHistoryEntry,
  SupplierPaymentRequestRecord,
} from './newSupplierPaymentRules';

export interface CreateSupplierPaymentRequestInput {
  conversationId: string;
  orderId: string;
  agreedAmountInr: number;
  description?: string;
  remarks?: string;
}

export interface CreateSupplierPaymentRequestResult {
  ok: boolean;
  paymentRequest?: SupplierPaymentRequestRecord;
  message?: BusinessChatMessage | null;
  error?: string;
}

export interface ManufacturerPayResult {
  ok: boolean;
  cancelled?: boolean;
  paymentRequest?: SupplierPaymentRequestRecord;
  orderPaymentStatus?: string;
  error?: string;
}

export interface CheckB2bStatusResult {
  ok: boolean;
  reconciled?: boolean;
  paymentStatus?: string;
  paymentRequest?: SupplierPaymentRequestRecord;
  message?: string;
  error?: string;
}

class NewSupplierPaymentService {
  async getEligibleOrders(conversationId: string): Promise<{
    ok: boolean;
    orders: EligibleOrderForPayment[];
    razorpayConfigured?: boolean;
    razorpayMode?: 'test' | 'live' | 'unconfigured';
    error?: string;
  }> {
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        orders?: EligibleOrderForPayment[];
        razorpayConfigured?: boolean;
        razorpayMode?: 'test' | 'live' | 'unconfigured';
        error?: string;
      }>('get-b2b-payment-data', { conversationId });

      if (!res.ok || !res.data?.ok) {
        return {
          ok: false,
          orders: [],
          error: res.error || `Unable to load eligible orders (${res.status}).`,
        };
      }

      return {
        ok: true,
        orders: Array.isArray(res.data.orders) ? res.data.orders : [],
        razorpayConfigured: Boolean(res.data.razorpayConfigured),
        razorpayMode: res.data.razorpayMode,
      };
    } catch (err: any) {
      return { ok: false, orders: [], error: err?.message || 'Unable to load eligible orders.' };
    }
  }

  async getConversationPaymentRequests(
    conversationId: string,
    orderId?: string
  ): Promise<{
    ok: boolean;
    paymentRequests: SupplierPaymentRequestRecord[];
    history: SupplierPaymentHistoryEntry[];
    error?: string;
  }> {
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        paymentRequests?: SupplierPaymentRequestRecord[];
        history?: SupplierPaymentHistoryEntry[];
        error?: string;
      }>('get-b2b-payment-data', { conversationId, orderId });

      if (!res.ok || !res.data?.ok) {
        return {
          ok: false,
          paymentRequests: [],
          history: [],
          error: res.error || 'Unable to load payment requests.',
        };
      }

      return {
        ok: true,
        paymentRequests: Array.isArray(res.data.paymentRequests) ? res.data.paymentRequests : [],
        history: Array.isArray(res.data.history) ? res.data.history : [],
      };
    } catch (err: any) {
      return {
        ok: false,
        paymentRequests: [],
        history: [],
        error: err?.message || 'Unable to load payment requests.',
      };
    }
  }

  async createPaymentRequest(
    input: CreateSupplierPaymentRequestInput
  ): Promise<CreateSupplierPaymentRequestResult> {
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        paymentRequest?: SupplierPaymentRequestRecord;
        message?: BusinessChatMessage | null;
        error?: string;
      }>('create-b2b-payment-request', input as unknown as Record<string, any>);

      if (!res.ok || !res.data?.ok || !res.data?.paymentRequest) {
        return {
          ok: false,
          error: res.error || `Failed to create Razorpay payment request (${res.status}).`,
        };
      }

      return {
        ok: true,
        paymentRequest: res.data.paymentRequest,
        message: res.data.message ?? null,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Network error while generating payment request.',
      };
    }
  }

  async cancelPaymentRequest(
    paymentRequestId: string,
    reason: string = 'Cancelled by supplier'
  ): Promise<{ ok: boolean; paymentRequest?: SupplierPaymentRequestRecord; error?: string }> {
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        paymentRequest?: SupplierPaymentRequestRecord;
        error?: string;
      }>('cancel-b2b-payment-request', { paymentRequestId, reason });

      if (!res.ok || !res.data?.ok) {
        return {
          ok: false,
          paymentRequest: res.data?.paymentRequest,
          error: res.error || 'Unable to cancel payment request.',
        };
      }

      return { ok: true, paymentRequest: res.data.paymentRequest };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to cancel payment request.' };
    }
  }

  async checkPaymentStatus(paymentRequestId: string): Promise<CheckB2bStatusResult> {
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        reconciled?: boolean;
        paymentStatus?: string;
        paymentRequest?: SupplierPaymentRequestRecord;
        message?: string;
        error?: string;
      }>('check-payment-status', {
        scope: 'b2b',
        paymentRequestId,
      });

      if (!res.ok || !res.data?.ok) {
        return {
          ok: false,
          paymentRequest: res.data?.paymentRequest,
          error: res.error || 'Unable to check payment status with Razorpay.',
        };
      }

      return {
        ok: true,
        reconciled: Boolean(res.data.reconciled),
        paymentStatus: res.data.paymentStatus,
        paymentRequest: res.data.paymentRequest,
        message: res.data.message,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Unable to check payment status with Razorpay.',
      };
    }
  }

  /**
   * Opens official Razorpay Checkout for the exact Edge-Function-generated Razorpay Order ID
   * and paise amount, then performs mandatory Edge Function signature + Razorpay API capture verification.
   * Never marks an order PAID on client click, modal dismissal, or uncaptured authorization.
   */
  async payAndVerifyRequest(params: {
    paymentRequest: SupplierPaymentRequestRecord;
    prefill?: { name?: string; email?: string; contact?: string };
  }): Promise<ManufacturerPayResult> {
    const { paymentRequest, prefill } = params;

    try {
      // 1. Fetch public checkout config from get-b2b-checkout-config Edge Function
      const cfgRes = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        keyId?: string;
        razorpayOrderId?: string;
        amountPaise?: number;
        orderId?: string;
        supplierName?: string;
        description?: string;
        error?: string;
      }>('get-b2b-checkout-config', { paymentRequestId: paymentRequest.id });

      const cfg = cfgRes.data;
      if (!cfgRes.ok || !cfg?.ok || !cfg?.keyId || !cfg?.razorpayOrderId) {
        return {
          ok: false,
          error: cfgRes.error || `Unable to start Razorpay checkout (${cfgRes.status}).`,
        };
      }

      // 2. Open Razorpay Checkout SDK (web checkout.js / native react-native-razorpay)
      const checkoutResult = await openRazorpayMobileCheckout({
        key: String(cfg.keyId),
        amount: Number(cfg.amountPaise),
        currency: 'INR',
        name: 'MA INTI PACHALLU · PicklePro B2B',
        description: `${cfg.description || `Order ${cfg.orderId}`} (${cfg.supplierName || paymentRequest.supplierName})`,
        order_id: String(cfg.razorpayOrderId),
        prefill: {
          name: prefill?.name || paymentRequest.manufacturerName || 'Manufacturer',
          email: prefill?.email || undefined,
          contact: prefill?.contact || undefined,
        },
        theme: { color: '#0E6626' },
      });

      if (checkoutResult.status === 'cancelled') {
        await invokeRazorpayEdgeFunction('mark-b2b-payment-failed', {
          paymentRequestId: paymentRequest.id,
          cancelledOnly: true,
          reason: checkoutResult.message || 'Payment modal closed by manufacturer.',
        }).catch(() => {});
        return {
          ok: false,
          cancelled: true,
          error: checkoutResult.message || 'Payment cancelled. Order was not charged.',
        };
      }

      if (checkoutResult.status === 'failed') {
        const failRes = await invokeRazorpayEdgeFunction<{
          ok: boolean;
          reconciledToPaid?: boolean;
          paymentRequest?: SupplierPaymentRequestRecord;
        }>('mark-b2b-payment-failed', {
          paymentRequestId: paymentRequest.id,
          cancelledOnly: false,
          reason: checkoutResult.message || 'Razorpay payment failed.',
        }).catch(() => null);

        if (failRes?.data?.reconciledToPaid && failRes.data.paymentRequest) {
          return {
            ok: true,
            paymentRequest: failRes.data.paymentRequest,
            orderPaymentStatus: 'PAID',
          };
        }

        return {
          ok: false,
          paymentRequest: failRes?.data?.paymentRequest,
          error: checkoutResult.message || 'Payment failed. Order was NOT marked paid.',
        };
      }

      // 3. Mandatory Edge Function HMAC signature + Razorpay Payments API capture verification
      const verifyRes = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        paymentRequest?: SupplierPaymentRequestRecord;
        orderPaymentStatus?: string;
        error?: string;
      }>('verify-b2b-payment', {
        paymentRequestId: paymentRequest.id,
        razorpay_order_id: checkoutResult.razorpayOrderId,
        razorpay_payment_id: checkoutResult.razorpayPaymentId,
        razorpay_signature: checkoutResult.razorpaySignature,
      });

      if (!verifyRes.ok || !verifyRes.data?.ok || !verifyRes.data?.paymentRequest) {
        return {
          ok: false,
          paymentRequest: verifyRes.data?.paymentRequest,
          orderPaymentStatus: verifyRes.data?.orderPaymentStatus,
          error:
            verifyRes.error ||
            'Payment verification failed on server. Order was NOT marked paid.',
        };
      }

      return {
        ok: true,
        paymentRequest: verifyRes.data.paymentRequest,
        orderPaymentStatus:
          verifyRes.data.orderPaymentStatus || verifyRes.data.paymentRequest.status,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Unexpected error during Razorpay payment.',
      };
    }
  }
}

export const newSupplierPaymentService = new NewSupplierPaymentService();
