import type { MatchHistoryItem, UserProfile, UserProfileWithHistory } from '../../../shared/index';

export interface CreateMatchRecordInput {
  roomName: string;
  hostUserId: string | null;
  hostMode: 'AUTO_PLAY' | 'MANUAL_MODERATOR';
  playerCount: number;
  winningFaction: string;
  startedAt: string;
  endedAt: string;
  players: Array<{
    userId: string;
    roleId: string;
    finalFaction: string;
    isAliveAtEnd: boolean;
    isWinner: boolean;
    rankDelta: number;
  }>;
}

export type AuthOperationResult =
  | { ok: true; user: UserProfile }
  | { ok: false; code: 'USERNAME_EXISTS' | 'INVALID_CREDENTIALS'; error: string };

export interface DatabaseRepository {
  readonly mode: 'supabase' | 'memory';
  registerUser(username: string, password: string): Promise<AuthOperationResult>;
  loginUser(username: string, password: string): Promise<AuthOperationResult>;
  getUserById(userId: string): Promise<UserProfile | null>;
  getUserProfileWithHistory(userId: string, limit?: number): Promise<UserProfileWithHistory | null>;
  updateUserAvatar(userId: string, avatarKey: string): Promise<UserProfile | null>;
  recordMatchResult(input: CreateMatchRecordInput): Promise<string>;
  getLeaderboard(limit?: number): Promise<UserProfile[]>;
  getRecentMatchesByUser(userId: string, limit?: number): Promise<MatchHistoryItem[]>;
}
