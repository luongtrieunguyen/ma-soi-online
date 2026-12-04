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
let cachedCloudflareServers: { servers: IceServerItem[]; expiresAt: number } | null = null;

async function fetchCloudflareTurnServers(): Promise<IceServerItem[]> {
  if (!env.cfTurnKeyId || !env.cfTurnApiToken) return [];

  if (cachedCloudflareServers && Date.now() < cachedCloudflareServers.expiresAt) {
    return cachedCloudflareServers.servers;
  }

  try {
    const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.cfTurnKeyId)}/credentials/generate-ice-servers`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.cfTurnApiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: 86400 }),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { iceServers?: IceServerItem[] };
    const list = Array.isArray(payload.iceServers) ? payload.iceServers : [];
    if (list.length > 0) {
      cachedCloudflareServers = {
        servers: list,
        expiresAt: Date.now() + 6 * 3600_000, // Cache 6h (credential TTL là 24h)
      };
      return list;
    }
  } catch (err) {
    console.warn('[Voice] Failed fetching Cloudflare TURN credentials:', err);
  }
  return [];
}

async function fetchMeteredTurnServers(): Promise<IceServerItem[]> {
  if (!env.meteredAppName || !env.meteredApiKey) return [];

  if (cachedMeteredServers && Date.now() < cachedMeteredServers.expiresAt) {
    return cachedMeteredServers.servers;
  }

  try {
    const cleanAppName = env.meteredAppName
      .replace(/^https?:\/\//i, '')
      .replace(/\.metered\.live.*$/i, '')
      .trim();
    const endpoint = `https://${encodeURIComponent(cleanAppName)}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(env.meteredApiKey)}`;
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

  const cloudflare = await fetchCloudflareTurnServers();
  if (cloudflare.length > 0) {
    hasTurn = true;
    for (const item of cloudflare) {
      servers.push(item);
    }
  }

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
