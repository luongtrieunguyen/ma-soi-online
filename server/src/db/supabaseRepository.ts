import type { MatchHistoryItem, UserProfile, UserProfileWithHistory } from '../../../shared/index';
import type { CreateMatchRecordInput, DatabaseRepository } from './types';
import { getSupabaseClient } from './supabaseClient';

interface UserRow {
  id: string;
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

  public async loginOrCreateUser(
    displayName: string,
    existingUserId?: string,
  ): Promise<{ user: UserProfile; isNewUser: boolean }> {
    const supabase = getSupabaseClient();
    const cleanName = displayName.trim();
    const nowIso = new Date().toISOString();

    if (existingUserId) {
      const { data: existing, error: fetchError } = await supabase
        .from('users')
        .select('*')
        .eq('id', existingUserId)
        .maybeSingle<UserRow>();

      if (fetchError) {
        throw new Error(`Supabase fetch user failed: ${fetchError.message}`);
      }

      if (existing) {
        const { data: updated, error: updateError } = await supabase
          .from('users')
          .update({
            display_name: cleanName,
            last_seen_at: nowIso,
          })
          .eq('id', existingUserId)
          .select('*')
          .single<UserRow>();

        if (updateError) {
          throw new Error(`Supabase update user failed: ${updateError.message}`);
        }
        return { user: mapUserRow(updated), isNewUser: false };
      }
    }

    const randomAvatarIndex = Math.floor(Math.random() * 8) + 1;
    const { data: created, error: insertError } = await supabase
      .from('users')
      .insert({
        display_name: cleanName,
        avatar_key: `avatar-${randomAvatarIndex}`,
        last_seen_at: nowIso,
      })
      .select('*')
      .single<UserRow>();

    if (insertError) {
      throw new Error(`Supabase create user failed: ${insertError.message}`);
    }

    return { user: mapUserRow(created), isNewUser: true };
  }

  public async getUserById(userId: string): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('users')
      .select('*')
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

  public async updateUserDisplayName(
    userId: string,
    displayName: string,
    avatarKey?: string,
  ): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    const patch: Record<string, string> = {
      display_name: displayName.trim(),
      last_seen_at: new Date().toISOString(),
    };
    if (avatarKey) {
      patch.avatar_key = avatarKey;
    }

    const { data, error } = await supabase
      .from('users')
      .update(patch)
      .eq('id', userId)
      .select('*')
      .maybeSingle<UserRow>();

    if (error) {
      throw new Error(`Supabase updateUserDisplayName failed: ${error.message}`);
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
      .select('*')
      .order('rank_points', { ascending: false })
      .order('games_won', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Supabase getLeaderboard failed: ${error.message}`);
    }
    return ((data ?? []) as UserRow[]).map(mapUserRow);
  }
}
