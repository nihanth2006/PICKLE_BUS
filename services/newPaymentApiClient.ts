export interface PaymentEndpointResolutionInput {
  platformOS: string;
  apiBaseUrl?: string | null;
  supabaseUrl?: string | null;
  supabaseAnonKey?: string | null;
}

export interface ResolvedPaymentEndpoints {
  mode: 'express-relative' | 'express-remote' | 'supabase-edge';
  createOrderUrl: string;
  verifyPaymentUrl: string;
  extraHeaders: Record<string, string>;
}

export function resolvePaymentEndpointUrls(
  input: PaymentEndpointResolutionInput
): ResolvedPaymentEndpoints {
  if (input.platformOS === 'web') {
    return {
      mode: 'express-relative',
      createOrderUrl: '/api/razorpay/create-order',
      verifyPaymentUrl: '/api/razorpay/verify-payment',
      extraHeaders: {},
    };
  }

  const cleanApiBase = typeof input.apiBaseUrl === 'string' ? input.apiBaseUrl.trim().replace(/\/+$/, '') : '';
  if (cleanApiBase.startsWith('http://') || cleanApiBase.startsWith('https://')) {
    return {
      mode: 'express-remote',
      createOrderUrl: `${cleanApiBase}/api/razorpay/create-order`,
      verifyPaymentUrl: `${cleanApiBase}/api/razorpay/verify-payment`,
      extraHeaders: {},
    };
  }

  const cleanSupabaseUrl =
    typeof input.supabaseUrl === 'string' ? input.supabaseUrl.trim().replace(/\/+$/, '') : '';
  const cleanAnonKey =
    typeof input.supabaseAnonKey === 'string' ? input.supabaseAnonKey.trim() : '';

  if (cleanSupabaseUrl.startsWith('http://') || cleanSupabaseUrl.startsWith('https://')) {
    return {
      mode: 'supabase-edge',
      createOrderUrl: `${cleanSupabaseUrl}/functions/v1/create-payment-order`,
      verifyPaymentUrl: `${cleanSupabaseUrl}/functions/v1/verify-payment`,
      extraHeaders: cleanAnonKey ? { apikey: cleanAnonKey } : {},
    };
  }

  throw new Error(
    'Backend API URL is not configured for native mobile builds. Set EXPO_PUBLIC_API_URL or EXPO_PUBLIC_SUPABASE_URL.'
  );
}
