import crypto from 'node:crypto';
import type { MatchHistoryItem, UserProfile, UserProfileWithHistory } from '../../../shared/index';
import { hashPassword, verifyPassword } from './password';
import type { AuthOperationResult, CreateMatchRecordInput, DatabaseRepository } from './types';
import { computeWinRate } from './supabaseRepository';

interface MemoryUserRecord {
  profile: UserProfile;
  passwordHash: string;
}

export class MemoryFallbackRepository implements DatabaseRepository {
  public readonly mode = 'memory' as const;
  private users = new Map<string, MemoryUserRecord>();
  private matchesByUser = new Map<string, MatchHistoryItem[]>();

  public async registerUser(username: string, password: string): Promise<AuthOperationResult> {
    if (this.users.has(username)) {
      return {
        ok: false,
        code: 'USERNAME_EXISTS',
        error: `Tên người dùng "${username}" đã tồn tại, vui lòng chọn tên khác.`,
      };
    }

    const nowIso = new Date().toISOString();
    const randomAvatarIndex = Math.floor(Math.random() * 8) + 1;
    const profile: UserProfile = {
      id: username,
      displayName: username,
      avatarKey: `avatar-${randomAvatarIndex}`,
      rankPoints: 1000,
      gamesPlayed: 0,
      gamesWon: 0,
      createdAt: nowIso,
      lastSeenAt: nowIso,
    };

    this.users.set(username, {
      profile,
      passwordHash: hashPassword(password),
    });

    return { ok: true, user: profile };
  }

  public async loginUser(username: string, password: string): Promise<AuthOperationResult> {
    const record = this.users.get(username);
    if (!record) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        error: `Không tìm thấy tài khoản "${username}" (lưu ý phân biệt chữ hoa/thường).`,
      };
    }

    if (!verifyPassword(password, record.passwordHash)) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Mật khẩu không chính xác.',
      };
    }

    const updatedProfile: UserProfile = {
      ...record.profile,
      lastSeenAt: new Date().toISOString(),
    };
    this.users.set(username, {
      ...record,
      profile: updatedProfile,
    });

    return { ok: true, user: updatedProfile };
  }

  public async getUserById(userId: string): Promise<UserProfile | null> {
    return this.users.get(userId)?.profile ?? null;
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

  public async updateUserAvatar(userId: string, avatarKey: string): Promise<UserProfile | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updatedProfile: UserProfile = {
      ...existing.profile,
      avatarKey,
      lastSeenAt: new Date().toISOString(),
    };
    this.users.set(userId, {
      ...existing,
      profile: updatedProfile,
    });
    return updatedProfile;
  }

  public async recordMatchResult(input: CreateMatchRecordInput): Promise<string> {
    const matchId = crypto.randomUUID();
    for (const p of input.players) {
      const record = this.users.get(p.userId);
      if (record) {
        this.users.set(p.userId, {
          ...record,
          profile: {
            ...record.profile,
            gamesPlayed: record.profile.gamesPlayed + 1,
            gamesWon: record.profile.gamesWon + (p.isWinner ? 1 : 0),
            rankPoints: Math.max(0, record.profile.rankPoints + p.rankDelta),
            lastSeenAt: new Date().toISOString(),
          },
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
      .map((r) => r.profile)
      .sort((a, b) => b.rankPoints - a.rankPoints || b.gamesWon - a.gamesWon)
      .slice(0, limit);
  }
}
