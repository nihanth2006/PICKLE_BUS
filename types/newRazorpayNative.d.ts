declare module 'react-native-razorpay' {
  export interface RazorpayNativeCheckoutOptions {
    key: string;
    amount: string | number;
    currency: string;
    order_id: string;
    name: string;
    description: string;
    image?: string;
    prefill?: {
      name?: string;
      email?: string;
      contact?: string;
    };
    notes?: Record<string, string>;
    theme?: {
      color?: string;
      backdrop_color?: string;
      hide_topbar?: boolean;
    };
  }

  export interface RazorpayNativeSuccessResponse {
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    razorpay_signature?: string;
  }

  export interface RazorpayNativeErrorResponse {
    code?: number | string;
    description?: string;
    details?: Record<string, unknown>;
    error?: {
      code?: string;
      description?: string;
      source?: string;
      step?: string;
      reason?: string;
    };
  }

  export default class RazorpayCheckout {
    static open(options: RazorpayNativeCheckoutOptions): Promise<RazorpayNativeSuccessResponse>;
    static onExternalWalletSelection(callback: (data: { external_wallet?: string }) => void): void;
  }
}
