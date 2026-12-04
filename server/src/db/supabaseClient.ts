import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!env.isSupabaseConfigured) {
    throw new Error('Supabase environment variables are not configured.');
  }
  if (!cachedClient) {
    if (env.supabaseServiceRoleKey.startsWith('sb_publishable')) {
      console.warn(
        '[DB] Cảnh báo: SUPABASE_SERVICE_ROLE_KEY đang là Publishable key (sb_publishable_...). Hãy đổi sang Secret key (sb_secret_... / service_role) để bypass RLS.',
      );
    }
    cachedClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedClient;
}
