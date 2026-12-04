import crypto from 'node:crypto';
import type { MatchHistoryItem, UserProfile, UserProfileWithHistory } from '../../../shared/index';
import type { CreateMatchRecordInput, DatabaseRepository } from './types';
import { computeWinRate } from './supabaseRepository';

export class MemoryFallbackRepository implements DatabaseRepository {
  public readonly mode = 'memory' as const;
  private users = new Map<string, UserProfile>();
  private matchesByUser = new Map<string, MatchHistoryItem[]>();

  public async loginOrCreateUser(
    displayName: string,
    existingUserId?: string,
  ): Promise<{ user: UserProfile; isNewUser: boolean }> {
    const cleanName = displayName.trim();
    const nowIso = new Date().toISOString();

    if (existingUserId && this.users.has(existingUserId)) {
      const existing = this.users.get(existingUserId)!;
      const updated: UserProfile = {
        ...existing,
        displayName: cleanName,
        lastSeenAt: nowIso,
      };
      this.users.set(existingUserId, updated);
      return { user: updated, isNewUser: false };
    }

    const id = existingUserId || crypto.randomUUID();
    const randomAvatarIndex = Math.floor(Math.random() * 8) + 1;
    const created: UserProfile = {
      id,
      displayName: cleanName,
      avatarKey: `avatar-${randomAvatarIndex}`,
      rankPoints: 1000,
      gamesPlayed: 0,
      gamesWon: 0,
      createdAt: nowIso,
      lastSeenAt: nowIso,
    };
    this.users.set(id, created);
    return { user: created, isNewUser: true };
  }

  public async getUserById(userId: string): Promise<UserProfile | null> {
    return this.users.get(userId) ?? null;
  }

  public async getRecentMatchesByUser(userId: string, limit = 10): Promise<MatchHistoryItem[]> {
    return (this.matchesByUser.get(userId) ?? []).slice(0, limit);
  }

  public async getUserProfileWithHistory(
    userId: string,
    limit = 10,
  ): Promise<UserProfileWithHistory | null> {
    const user = await this.getUserById(userId);
    if (!user) return null;
    const recentMatches = await this.getRecentMatchesByUser(userId, limit);
    return {
      ...user,
      winRate: computeWinRate(user.gamesPlayed, user.gamesWon),
      recentMatches,
    };
  }

  public async updateUserDisplayName(
    userId: string,
    displayName: string,
    avatarKey?: string,
  ): Promise<UserProfile | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: UserProfile = {
      ...existing,
      displayName: displayName.trim(),
      avatarKey: avatarKey ?? existing.avatarKey,
      lastSeenAt: new Date().toISOString(),
    };
    this.users.set(userId, updated);
    return updated;
  }

  public async recordMatchResult(input: CreateMatchRecordInput): Promise<string> {
    const matchId = crypto.randomUUID();
    for (const p of input.players) {
      const user = this.users.get(p.userId);
      if (user) {
        this.users.set(p.userId, {
          ...user,
          gamesPlayed: user.gamesPlayed + 1,
          gamesWon: user.gamesWon + (p.isWinner ? 1 : 0),
          rankPoints: Math.max(0, user.rankPoints + p.rankDelta),
          lastSeenAt: new Date().toISOString(),
        });
      }
      const history = this.matchesByUser.get(p.userId) ?? [];
      history.unshift({
        matchId,
        roomName: input.roomName,
        roleId: p.roleId,
        finalFaction: p.finalFaction,
        winningFaction: input.winningFaction,
        isWinner: p.isWinner,
        rankDelta: p.rankDelta,
        playerCount: input.playerCount,
        endedAt: input.endedAt,
      });
      this.matchesByUser.set(p.userId, history.slice(0, 30));
    }
    return matchId;
  }

  public async getLeaderboard(limit = 20): Promise<UserProfile[]> {
    return Array.from(this.users.values())
      .sort((a, b) => b.rankPoints - a.rankPoints || b.gamesWon - a.gamesWon)
      .slice(0, limit);
  }
}
