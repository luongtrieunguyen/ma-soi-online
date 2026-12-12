export const USERNAME_REGEX = /^[A-Za-z0-9_]{3,24}$/;
export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 64;

export function validateUsernameInput(raw: string): string | null {
  if (raw.length === 0) {
    return 'Vui lòng nhập tên người dùng.';
  }
  if (/\s/.test(raw)) {
    return 'Tên người dùng không được chứa dấu cách.';
  }
  if (!USERNAME_REGEX.test(raw)) {
    return 'Tên người dùng phải dài 3–24 ký tự và chỉ gồm chữ cái (a-z, A-Z), chữ số (0-9) hoặc dấu gạch dưới (_).';
  }
  return null;
}

export function validatePasswordInput(raw: string): string | null {
  if (raw.length < MIN_PASSWORD_LENGTH || raw.length > MAX_PASSWORD_LENGTH) {
    return `Mật khẩu phải có độ dài từ ${MIN_PASSWORD_LENGTH} đến ${MAX_PASSWORD_LENGTH} ký tự.`;
  }
  return null;
}

export interface UserProfile {
  id: string; // Chính là tên người dùng duy nhất (phân biệt chữ hoa/thường)
  displayName: string;
  avatarKey: string;
  rankPoints: number;
  gamesPlayed: number;
  gamesWon: number;
  createdAt: string;
  lastSeenAt: string;
  isAdmin?: boolean;
}

export interface MatchHistoryItem {
  matchId: string;
  roomName: string;
  roleId: string;
  finalFaction: string;
  winningFaction: string;
  isWinner: boolean;
  rankDelta: number;
  playerCount: number;
  endedAt: string;
}

export interface UserProfileWithHistory extends UserProfile {
  winRate: number;
  recentMatches: MatchHistoryItem[];
}

export interface AuthCredentialsRequest {
  username: string;
  password: string;
}

export type LoginRequest = AuthCredentialsRequest;
export type RegisterRequest = AuthCredentialsRequest;

export interface LoginResponse {
  user: UserProfile;
  sessionToken?: string;
}

export interface SessionRestoreResponse {
  user: UserProfile;
  activeRoomId: string | null;
}
