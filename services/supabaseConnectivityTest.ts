import { getSupabaseConfigStatus, probeSupabaseAuthHealth, supabase } from '@/lib/supabase';

export interface SupabaseConnectivityResult {
  clientInitialized: boolean;
  apiReachable: boolean;
  databaseQuerySuccessful: boolean;
  tableRowCount?: number;
  error?: string;
}

/**
 * Safe read-only Supabase connectivity verification.
 * Never logs or returns secret keys.
 */
export async function testSupabaseConnection(): Promise<SupabaseConnectivityResult> {
  const config = getSupabaseConfigStatus();
  if (!config.initialized || !supabase) {
    return {
      clientInitialized: false,
      apiReachable: false,
      databaseQuerySuccessful: false,
      error: 'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY.',
    };
  }

  const apiReachable = await probeSupabaseAuthHealth();

  try {
    const { data, error } = await supabase
      .from('customer_products')
      .select('id')
      .limit(1);

    if (error) {
      return {
        clientInitialized: true,
        apiReachable,
        databaseQuerySuccessful: false,
        error: `${error.code ?? 'DB_ERROR'}: ${error.message}`,
      };
    }

    return {
      clientInitialized: true,
      apiReachable: true,
      databaseQuerySuccessful: true,
      tableRowCount: data?.length ?? 0,
    };
  } catch (err: any) {
    return {
      clientInitialized: true,
      apiReachable,
      databaseQuerySuccessful: false,
      error: err?.message ?? 'Unexpected connection error',
    };
  }
}
