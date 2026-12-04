import { env } from '../config/env';
import { MemoryFallbackRepository } from './memoryFallbackRepository';
import { SupabaseRepository } from './supabaseRepository';
import type { DatabaseRepository } from './types';

let repositoryInstance: DatabaseRepository | null = null;

export function getDatabaseRepository(): DatabaseRepository {
  if (!repositoryInstance) {
    if (env.isSupabaseConfigured) {
      repositoryInstance = new SupabaseRepository();
      console.log('[DB] Using Supabase PostgreSQL repository');
    } else {
      repositoryInstance = new MemoryFallbackRepository();
      console.warn(
        '[DB] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Using temporary In-Memory repository until .env is configured.',
      );
    }
  }
  return repositoryInstance;
}

export type { CreateMatchRecordInput, DatabaseRepository } from './types';
