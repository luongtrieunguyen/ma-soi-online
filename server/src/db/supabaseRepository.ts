import type { MatchHistoryItem, UserProfile, UserProfileWithHistory } from '../../../shared/index';
import { hashPassword, verifyPassword } from './password';
import type { AuthOperationResult, CreateMatchRecordInput, DatabaseRepository } from './types';
import { getSupabaseClient } from './supabaseClient';

const PUBLIC_USER_COLUMNS =
  'id, display_name, avatar_key, rank_points, games_played, games_won, created_at, last_seen_at';

interface UserRow {
  id: string;
  password_hash?: string;
  display_name: string;
  avatar_key: string;
  rank_points: number;
  games_played: number;
  games_won: number;
  created_at: string;
  last_seen_at: string;
}

interface MatchPlayerJoinRow {
  match_id: string;
  role_id: string;
  final_faction: string;
  is_winner: boolean;
  rank_delta: number;
  matches: {
    room_name: string;
    player_count: number;
    winning_faction: string;
    ended_at: string;
  } | null;
}

function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarKey: row.avatar_key,
    rankPoints: row.rank_points,
    gamesPlayed: row.games_played,
    gamesWon: row.games_won,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  };
}

export function computeWinRate(played: number, won: number): number {
  if (played <= 0) return 0;
  return Math.round((won / played) * 100);
}

export class SupabaseRepository implements DatabaseRepository {
  public readonly mode = 'supabase' as const;

  public async registerUser(username: string, password: string): Promise<AuthOperationResult> {
    const supabase = getSupabaseClient();
    const nowIso = new Date().toISOString();

    const { data: existing, error: checkError } = await supabase
      .from('users')
      .select('id')
      .eq('id', username)
      .maybeSingle<{ id: string }>();

    if (checkError) {
      throw new Error(`Supabase check username failed: ${checkError.message}`);
    }

    if (existing) {
      return {
        ok: false,
        code: 'USERNAME_EXISTS',
        error: `Tên người dùng "${username}" đã tồn tại, vui lòng chọn tên khác.`,
      };
    }

    const randomAvatarIndex = Math.floor(Math.random() * 8) + 1;
    const { data: created, error: insertError } = await supabase
      .from('users')
      .insert({
        id: username,
        password_hash: hashPassword(password),
        display_name: username,
        avatar_key: `avatar-${randomAvatarIndex}`,
        last_seen_at: nowIso,
      })
      .select(PUBLIC_USER_COLUMNS)
      .single<UserRow>();

    if (insertError) {
      if (insertError.code === '23505') {
        return {
          ok: false,
          code: 'USERNAME_EXISTS',
          error: `Tên người dùng "${username}" đã tồn tại, vui lòng chọn tên khác.`,
        };
      }
      throw new Error(`Supabase create user failed: ${insertError.message}`);
    }

    return { ok: true, user: mapUserRow(created) };
  }

  public async loginUser(username: string, password: string): Promise<AuthOperationResult> {
    const supabase = getSupabaseClient();
    const { data: existing, error: fetchError } = await supabase
      .from('users')
      .select('*')
      .eq('id', username)
      .maybeSingle<UserRow>();

    if (fetchError) {
      throw new Error(`Supabase login fetch user failed: ${fetchError.message}`);
    }

    if (!existing) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        error: `Không tìm thấy tài khoản "${username}" (lưu ý phân biệt chữ hoa/thường).`,
      };
    }

    if (!existing.password_hash || !verifyPassword(password, existing.password_hash)) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Mật khẩu không chính xác.',
      };
    }

    const { data: updated, error: updateError } = await supabase
      .from('users')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', username)
      .select(PUBLIC_USER_COLUMNS)
      .single<UserRow>();

    if (updateError) {
      throw new Error(`Supabase update last_seen_at failed: ${updateError.message}`);
    }

    return { ok: true, user: mapUserRow(updated) };
  }

  public async getUserById(userId: string): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .select(PUBLIC_USER_COLUMNS)
      .eq('id', userId)
      .maybeSingle<UserRow>();

    if (error) {
      throw new Error(`Supabase getUserById failed: ${error.message}`);
    }
    return data ? mapUserRow(data) : null;
  }

  public async getRecentMatchesByUser(userId: string, limit = 10): Promise<MatchHistoryItem[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('match_players')
      .select('match_id, role_id, final_faction, is_winner, rank_delta, matches(room_name, player_count, winning_faction, ended_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Supabase getRecentMatchesByUser failed: ${error.message}`);
    }

    const rows = (data ?? []) as unknown as MatchPlayerJoinRow[];
    return rows.map((row) => ({
      matchId: row.match_id,
      roomName: row.matches?.room_name ?? 'Phòng Ma Sói',
      roleId: row.role_id,
      finalFaction: row.final_faction,
      winningFaction: row.matches?.winning_faction ?? 'NONE',
      isWinner: row.is_winner,
      rankDelta: row.rank_delta,
      playerCount: row.matches?.player_count ?? 0,
      endedAt: row.matches?.ended_at ?? new Date().toISOString(),
    }));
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
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .update({
        avatar_key: avatarKey,
        last_seen_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select(PUBLIC_USER_COLUMNS)
      .maybeSingle<UserRow>();

    if (error) {
      throw new Error(`Supabase updateUserAvatar failed: ${error.message}`);
    }
    return data ? mapUserRow(data) : null;
  }

  public async recordMatchResult(input: CreateMatchRecordInput): Promise<string> {
    const supabase = getSupabaseClient();
    const { data: matchRow, error: matchErr } = await supabase
      .from('matches')
      .insert({
        room_name: input.roomName,
        host_user_id: input.hostUserId,
        host_mode: input.hostMode,
        player_count: input.playerCount,
        winning_faction: input.winningFaction,
        started_at: input.startedAt,
        ended_at: input.endedAt,
      })
      .select('id')
      .single<{ id: string }>();

    if (matchErr) {
      throw new Error(`Supabase insert match failed: ${matchErr.message}`);
    }

    if (input.players.length > 0) {
      const playerRows = input.players.map((p) => ({
        match_id: matchRow.id,
        user_id: p.userId,
        role_id: p.roleId,
        final_faction: p.finalFaction,
        is_alive_at_end: p.isAliveAtEnd,
        is_winner: p.isWinner,
        rank_delta: p.rankDelta,
      }));

      const { error: mpErr } = await supabase.from('match_players').insert(playerRows);
      if (mpErr) {
        throw new Error(`Supabase insert match_players failed: ${mpErr.message}`);
      }

      // Cập nhật thống kê từng user
      for (const p of input.players) {
        const current = await this.getUserById(p.userId);
        if (!current) continue;
        const { error: statErr } = await supabase
          .from('users')
          .update({
            games_played: current.gamesPlayed + 1,
            games_won: current.gamesWon + (p.isWinner ? 1 : 0),
            rank_points: Math.max(0, current.rankPoints + p.rankDelta),
            last_seen_at: new Date().toISOString(),
          })
          .eq('id', p.userId);

        if (statErr) {
          console.error(`[DB] Failed updating stats for user ${p.userId}:`, statErr.message);
        }
      }
    }

    console.log(
      `[DB] Saved match ${matchRow.id} (${input.players.length} players, winner: ${input.winningFaction})`,
    );
    return matchRow.id;
  }

  public async getLeaderboard(limit = 20): Promise<UserProfile[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .select(PUBLIC_USER_COLUMNS)
      .order('rank_points', { ascending: false })
      .order('games_won', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Supabase getLeaderboard failed: ${error.message}`);
    }
    return ((data ?? []) as UserRow[]).map(mapUserRow);
  }
}
