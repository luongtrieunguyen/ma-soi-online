import { Router } from 'express';
import { env } from '../config/env';

export interface IceServerItem {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const DEFAULT_STUN_SERVERS: IceServerItem[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

let cachedMeteredServers: { servers: IceServerItem[]; expiresAt: number } | null = null;

async function fetchMeteredTurnServers(): Promise<IceServerItem[]> {
  if (!env.meteredAppName || !env.meteredApiKey) return [];

  if (cachedMeteredServers && Date.now() < cachedMeteredServers.expiresAt) {
    return cachedMeteredServers.servers;
  }

  try {
    const endpoint = `https://${encodeURIComponent(env.meteredAppName)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(env.meteredApiKey)}`;
    const response = await fetch(endpoint);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const raw = (await response.json()) as IceServerItem[];
    if (Array.isArray(raw) && raw.length > 0) {
      cachedMeteredServers = {
        servers: raw,
        expiresAt: Date.now() + 5 * 60_000,
      };
      return raw;
    }
  } catch (err) {
    console.warn('[Voice] Failed fetching Metered TURN credentials:', err);
  }
  return [];
}

export const voiceRouter = Router();

voiceRouter.get('/ice-servers', async (_req, res) => {
  const servers: IceServerItem[] = [...DEFAULT_STUN_SERVERS];
  let hasTurn = false;

  if (env.turnUrls.length > 0) {
    hasTurn = true;
    servers.push({
      urls: env.turnUrls.length === 1 ? env.turnUrls[0]! : env.turnUrls,
      ...(env.turnUsername ? { username: env.turnUsername } : {}),
      ...(env.turnCredential ? { credential: env.turnCredential } : {}),
    });
  }

  const metered = await fetchMeteredTurnServers();
  if (metered.length > 0) {
    hasTurn = true;
    for (const item of metered) {
      servers.push(item);
    }
  }

  res.json({
    ok: true,
    data: {
      iceServers: servers,
      hasTurn,
    },
  });
});
