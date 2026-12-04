export interface UserProfile {
  id: string;
  displayName: string;
  avatarKey: string;
  rankPoints: number;
  gamesPlayed: number;
  gamesWon: number;
  createdAt: string;
  lastSeenAt: string;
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

export interface LoginRequest {
  displayName: string;
  existingUserId?: string;
}

export interface LoginResponse {
  user: UserProfile;
  isNewUser: boolean;
}
