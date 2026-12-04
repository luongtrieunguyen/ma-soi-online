import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../.env') });

function resolveClientOrigins(): string | string[] {
  const raw = process.env.CLIENT_ORIGIN?.trim();
  if (raw) {
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length === 1 ? list[0]! : list;
  }
  const renderUrl = process.env.RENDER_EXTERNAL_URL?.trim();
  if (renderUrl) {
    return renderUrl;
  }
  return 'http://localhost:5173';
}

export const env = {
  port: Number(process.env.PORT ?? 3001),
  clientOrigin: resolveClientOrigins(),
  supabaseUrl: process.env.SUPABASE_URL?.trim() ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
  turnUrls: (process.env.TURN_URL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  turnUsername: process.env.TURN_USERNAME?.trim() ?? '',
  turnCredential: process.env.TURN_CREDENTIAL?.trim() ?? '',
  meteredAppName: process.env.METERED_APP_NAME?.trim() ?? '',
  meteredApiKey: process.env.METERED_API_KEY?.trim() ?? '',
  cfTurnKeyId: process.env.CF_TURN_KEY_ID?.trim() ?? '',
  cfTurnApiToken: process.env.CF_TURN_API_TOKEN?.trim() ?? '',
  get isSupabaseConfigured(): boolean {
    return (
      this.supabaseUrl.length > 0 &&
      this.supabaseServiceRoleKey.length > 0 &&
      !this.supabaseUrl.includes('your-project-ref')
    );
  },
};
