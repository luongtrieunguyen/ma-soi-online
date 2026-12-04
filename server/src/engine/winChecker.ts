import type { FactionWinId } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

export type WinCheckResult =
  | { hasWinner: false }
  | {
      hasWinner: true;
      winningFaction: FactionWinId;
      reason: string;
      winnerUserIds: string[];
    };

function isCrossFactionLoversCouple(
  room: InternalRoomState,
  p1: InternalPlayerState,
  p2: InternalPlayerState,
): boolean {
  if (!room.settings.roleRules.cupid_cross_faction_third_party) return false;
  return (
    p1.loverPartnerUserId === p2.userId &&
    p2.loverPartnerUserId === p1.userId &&
    p1.effectiveFaction !== p2.effectiveFaction
  );
}

export function checkWinCondition(
  room: InternalRoomState,
  context: { lynchedUserId?: string } = {},
): WinCheckResult {
  const allPlayers = Array.from(room.players.values()).filter(
    (p) => !p.isSpectatorModerator,
  );
  const alivePlayers = allPlayers.filter((p) => p.isAlive);

  // 1. Thằng Ngố (Fool) bị treo cổ ban ngày -> thắng ngay lập tức
  if (context.lynchedUserId) {
    const lynched = room.players.get(context.lynchedUserId);
    if (lynched && lynched.roleId === 'fool') {
      return {
        hasWinner: true,
        winningFaction: 'SOLO',
        reason: `${lynched.displayName} (Thằng Ngố) đã lừa được cả làng treo cổ mình!`,
        winnerUserIds: [lynched.userId],
      };
    }
  }

  // 2. Kẻ Thổi Sáo (Pied Piper) thôi miên hết người sống còn lại -> thắng ngay
  const alivePiedPiper = alivePlayers.find((p) => p.roleId === 'pied_piper');
  if (alivePiedPiper) {
    const others = alivePlayers.filter((p) => p.userId !== alivePiedPiper.userId);
    if (others.length > 0 && others.every((p) => p.isHypnotized)) {
      return {
        hasWinner: true,
        winningFaction: 'SOLO',
        reason: `${alivePiedPiper.displayName} (Kẻ Thổi Sáo) đã thôi miên toàn bộ người còn sống!`,
        winnerUserIds: [alivePiedPiper.userId],
      };
    }
  }

  // 3. Cặp Đôi khác phe còn sống cuối cùng
  if (alivePlayers.length === 2) {
    const [p1, p2] = alivePlayers;
    if (p1 && p2 && isCrossFactionLoversCouple(room, p1, p2)) {
      return {
        hasWinner: true,
        winningFaction: 'LOVERS',
        reason: `Cặp Đôi ${p1.displayName} & ${p2.displayName} đã sống sót đến cuối cùng!`,
        winnerUserIds: [p1.userId, p2.userId],
      };
    }
  }

  // 4. Sói Trắng là người duy nhất sống sót cuối cùng
  if (alivePlayers.length === 1 && alivePlayers[0]?.roleId === 'white_wolf') {
    const ww = alivePlayers[0];
    return {
      hasWinner: true,
      winningFaction: 'SOLO',
      reason: `${ww.displayName} (Người Sói Trắng) là kẻ duy nhất sống sót cuối cùng!`,
      winnerUserIds: [ww.userId],
    };
  }

  // 5. Toàn bộ cùng chết -> Hòa
  if (alivePlayers.length === 0) {
    return {
      hasWinner: true,
      winningFaction: 'NONE',
      reason: 'Không còn ai sống sót trên bàn chơi — Ván đấu hòa!',
      winnerUserIds: [],
    };
  }

  // 6. So sánh Phe Sói vs Phe Dân & Phe khác
  const aliveWolves = alivePlayers.filter(
    (p) => p.effectiveFaction === 'WEREWOLF' || p.roleId === 'white_wolf',
  );
  const aliveNonWolves = alivePlayers.filter(
    (p) => p.effectiveFaction !== 'WEREWOLF' && p.roleId !== 'white_wolf',
  );
  const aliveWhiteWolf = alivePlayers.some((p) => p.roleId === 'white_wolf');
  const aliveSoloThreat = Boolean(alivePiedPiper) || aliveWhiteWolf;

  if (aliveWolves.length === 0 && !aliveSoloThreat) {
    const villagerWinners = allPlayers
      .filter((p) => p.effectiveFaction === 'VILLAGER')
      .map((p) => p.userId);
    return {
      hasWinner: true,
      winningFaction: 'VILLAGER',
      reason: 'Toàn bộ Ma Sói và thế lực hắc ám đã bị tiêu diệt. Phe Dân Làng chiến thắng!',
      winnerUserIds: villagerWinners,
    };
  }

  if (aliveWolves.length > 0 && aliveWolves.length >= aliveNonWolves.length && !aliveWhiteWolf) {
    const wolfWinners = allPlayers
      .filter((p) => p.effectiveFaction === 'WEREWOLF')
      .map((p) => p.userId);
    return {
      hasWinner: true,
      winningFaction: 'WEREWOLF',
      reason: 'Số lượng Ma Sói đã áp đảo Dân Làng. Phe Ma Sói chiến thắng!',
      winnerUserIds: wolfWinners,
    };
  }

  return { hasWinner: false };
}
