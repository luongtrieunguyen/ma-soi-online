import type { LoginResponse, UserProfile, UserProfileWithHistory } from '@shared/index';

const STORAGE_USER_ID_KEY = 'ma_soi_user_id';
const STORAGE_USER_NAME_KEY = 'ma_soi_display_name';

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

export function getSavedSessionIds(): { userId: string | null; displayName: string | null } {
  return {
    userId: localStorage.getItem(STORAGE_USER_ID_KEY),
    displayName: localStorage.getItem(STORAGE_USER_NAME_KEY),
  };
}

export function saveSessionIds(user: UserProfile): void {
  localStorage.setItem(STORAGE_USER_ID_KEY, user.id);
  localStorage.setItem(STORAGE_USER_NAME_KEY, user.displayName);
}

export function clearSessionIds(): void {
  localStorage.removeItem(STORAGE_USER_ID_KEY);
  localStorage.removeItem(STORAGE_USER_NAME_KEY);
}

export async function loginUser(
  displayName: string,
  existingUserId?: string,
): Promise<LoginResponse> {
  const result = await requestJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ displayName, existingUserId }),
  });
  saveSessionIds(result.user);
  return result;
}

export async function fetchUserProfile(userId: string): Promise<UserProfileWithHistory> {
  return requestJson<UserProfileWithHistory>(`/api/users/${encodeURIComponent(userId)}/profile`);
}

export async function updateUserProfile(
  userId: string,
  payload: { displayName: string; avatarKey?: string },
): Promise<UserProfile> {
  const updated = await requestJson<UserProfile>(
    `/api/users/${encodeURIComponent(userId)}/profile`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  saveSessionIds(updated);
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
