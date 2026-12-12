import type {
  LoginResponse,
  SessionRestoreResponse,
  UserProfile,
  UserProfileWithHistory,
} from '@shared/index';

const STORAGE_USERNAME_KEY = 'ma_soi_username';
const STORAGE_SESSION_TOKEN_KEY = 'ma_soi_session_token';
const STORAGE_ACTIVE_ROOM_KEY = 'ma_soi_active_room_id';
const LEGACY_USER_ID_KEY = 'ma_soi_user_id';
const LEGACY_USER_NAME_KEY = 'ma_soi_display_name';

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || !json.ok || json.data === undefined) {
    throw new Error(json.error ?? `Lỗi máy chủ (${res.status})`);
  }
  return json.data;
}

export function getSavedUsername(): string {
  return localStorage.getItem(STORAGE_USERNAME_KEY) ?? '';
}

export function getSavedSessionToken(): string | null {
  return localStorage.getItem(STORAGE_SESSION_TOKEN_KEY);
}

export function getSavedActiveRoomId(): string | null {
  return localStorage.getItem(STORAGE_ACTIVE_ROOM_KEY);
}

export function setSavedActiveRoomId(roomId: string | null): void {
  if (roomId) {
    localStorage.setItem(STORAGE_ACTIVE_ROOM_KEY, roomId);
  } else {
    localStorage.removeItem(STORAGE_ACTIVE_ROOM_KEY);
  }
}

export function saveSessionAuth(user: UserProfile, sessionToken?: string): void {
  localStorage.setItem(STORAGE_USERNAME_KEY, user.id);
  if (sessionToken) {
    localStorage.setItem(STORAGE_SESSION_TOKEN_KEY, sessionToken);
  }
}

export function clearSessionIds(): void {
  localStorage.removeItem(STORAGE_USERNAME_KEY);
  localStorage.removeItem(STORAGE_SESSION_TOKEN_KEY);
  localStorage.removeItem(STORAGE_ACTIVE_ROOM_KEY);
  localStorage.removeItem(LEGACY_USER_ID_KEY);
  localStorage.removeItem(LEGACY_USER_NAME_KEY);
}

export async function loginUser(username: string, password: string): Promise<LoginResponse> {
  const result = await requestJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  saveSessionAuth(result.user, result.sessionToken);
  return result;
}

export async function registerUser(username: string, password: string): Promise<LoginResponse> {
  const result = await requestJson<LoginResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  saveSessionAuth(result.user, result.sessionToken);
  return result;
}

export async function restoreSession(): Promise<SessionRestoreResponse | null> {
  const token = getSavedSessionToken();
  if (!token) return null;
  try {
    const result = await requestJson<SessionRestoreResponse>('/api/auth/session', {
      headers: { Authorization: `Bearer ${token}` },
    });
    saveSessionAuth(result.user);
    return result;
  } catch {
    localStorage.removeItem(STORAGE_SESSION_TOKEN_KEY);
    localStorage.removeItem(STORAGE_ACTIVE_ROOM_KEY);
    return null;
  }
}

export async function fetchUserProfile(userId: string): Promise<UserProfileWithHistory> {
  return requestJson<UserProfileWithHistory>(`/api/users/${encodeURIComponent(userId)}/profile`);
}

export async function updateUserProfile(
  userId: string,
  payload: { avatarKey: string },
): Promise<UserProfile> {
  const updated = await requestJson<UserProfile>(
    `/api/users/${encodeURIComponent(userId)}/profile`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  saveSessionAuth(updated);
  return updated;
}

export async function fetchLeaderboard(): Promise<UserProfile[]> {
  return requestJson<UserProfile[]>('/api/users/leaderboard');
}

export interface IceServersResponse {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
}

export async function fetchIceServers(): Promise<IceServersResponse> {
  return requestJson<IceServersResponse>('/api/voice/ice-servers');
}
