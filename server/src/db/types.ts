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

export interface DatabaseRepository {
  readonly mode: 'supabase' | 'memory';
  loginOrCreateUser(displayName: string, existingUserId?: string): Promise<{
    user: UserProfile;
    isNewUser: boolean;
  }>;
  getUserById(userId: string): Promise<UserProfile | null>;
  getUserProfileWithHistory(userId: string, limit?: number): Promise<UserProfileWithHistory | null>;
  updateUserDisplayName(userId: string, displayName: string, avatarKey?: string): Promise<UserProfile | null>;
  recordMatchResult(input: CreateMatchRecordInput): Promise<string>;
  getLeaderboard(limit?: number): Promise<UserProfile[]>;
  getRecentMatchesByUser(userId: string, limit?: number): Promise<MatchHistoryItem[]>;
}
