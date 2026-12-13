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

const SOLO_KILLER_ROLES = new Set([
  'lone_wolf',
  'serial_killer',
  'arsonist',
  'bomber',
  'cannibal',
  'hacker',
  'illusionist',
  'shapeshifter_wolf',
  'bandit',
  'zombie',
  'cult_leader',
  'pied_piper',
]);

export function isThirdPartyLoversCouple(
  room: InternalRoomState,
  p1: InternalPlayerState,
  p2: InternalPlayerState,
): boolean {
  if (p1.loverPartnerUserId !== p2.userId || p2.loverPartnerUserId !== p1.userId) {
    return false;
  }
  if (p1.effectiveFaction !== p2.effectiveFaction) {
    return Boolean(room.settings.roleRules.cupid_cross_faction_third_party);
  }
  return Boolean(room.settings.roleRules.cupid_same_faction_third_party);
}

export function isPlayerInThirdPartyLovers(
  room: InternalRoomState,
  player: InternalPlayerState,
): boolean {
  if (!player.loverPartnerUserId) return false;
  const partner = room.players.get(player.loverPartnerUserId);
  if (!partner) return false;
  return isThirdPartyLoversCouple(room, player, partner);
}

export function checkWinCondition(
  room: InternalRoomState,
  context: { lynchedUserId?: string } = {},
): WinCheckResult {
  const allPlayers = Array.from(room.players.values()).filter(
    (p) => !p.isSpectatorModerator && !p.isSpectator,
  );
  const alivePlayers = allPlayers.filter((p) => p.isAlive);

  // 1. Thằng Ngố hoặc Thợ Săn Người thắng ngay khi treo cổ đúng mục tiêu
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

    const winningHeadhunter = alivePlayers.find(
      (p) => p.roleId === 'headhunter' && p.headhunterTargetUserId === context.lynchedUserId,
    );
    if (winningHeadhunter) {
      return {
        hasWinner: true,
        winningFaction: 'SOLO',
        reason: `${winningHeadhunter.displayName} (Thợ Săn Người) đã khiến làng treo cổ đúng mục tiêu!`,
        winnerUserIds: [winningHeadhunter.userId],
      };
    }
  }

  // 2. Kẻ Thổi Sáo thôi miên hết người còn sống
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

  // 3. Xác Sống / Giáo Phái / Côn Đồ kiểm soát toàn bộ người sống
  if (alivePlayers.length > 0 && alivePlayers.every((p) => p.isZombie)) {
    return {
      hasWinner: true,
      winningFaction: 'SOLO',
      reason: 'Toàn bộ ngôi làng đã bị biến thành Xác Sống!',
      winnerUserIds: alivePlayers.map((p) => p.userId),
    };
  }

  if (alivePlayers.length > 0 && alivePlayers.every((p) => p.isCultMember)) {
    return {
      hasWinner: true,
      winningFaction: 'SOLO',
      reason: 'Toàn bộ người sống đã quy phục Giáo Phái!',
      winnerUserIds: alivePlayers.map((p) => p.userId),
    };
  }

  if (alivePlayers.length > 0 && alivePlayers.every((p) => p.isBanditAccomplice)) {
    return {
      hasWinner: true,
      winningFaction: 'SOLO',
      reason: 'Băng Côn Đồ đã hoàn toàn kiểm soát ngôi làng!',
      winnerUserIds: alivePlayers.map((p) => p.userId),
    };
  }

  // 4. Cặp Đôi phe độc lập sống sót cuối cùng (2 người cuối cùng còn lại trên sân)
  if (alivePlayers.length === 2) {
    const [p1, p2] = alivePlayers;
    if (p1 && p2 && isThirdPartyLoversCouple(room, p1, p2)) {
      return {
        hasWinner: true,
        winningFaction: 'LOVERS',
        reason: `Cặp Đôi ${p1.displayName} & ${p2.displayName} đã sống sót đến cuối cùng!`,
        winnerUserIds: [p1.userId, p2.userId],
      };
    }
  }

  // 5. Một Sát Thủ Solo / Sói Cô Độc sống sót duy nhất cuối cùng
  if (alivePlayers.length === 1) {
    const sole = alivePlayers[0]!;
    if (sole.roleId && SOLO_KILLER_ROLES.has(sole.roleId)) {
      return {
        hasWinner: true,
        winningFaction: 'SOLO',
        reason: `${sole.displayName} là kẻ sống sót duy nhất cuối cùng và giành chiến thắng Solo!`,
        winnerUserIds: [sole.userId],
      };
    }
  }

  // 6. Toàn bộ cùng chết -> Hòa
  if (alivePlayers.length === 0) {
    return {
      hasWinner: true,
      winningFaction: 'NONE',
      reason: 'Không còn ai sống sót trên bàn chơi - Ván đấu hòa!',
      winnerUserIds: [],
    };
  }

  // Nếu còn Cặp Đôi phe độc lập đang sống (và tổng số người sống > 2), ván đấu phải tiếp diễn
  // (kể cả khi phe Sói đã đông hơn hoặc các Sói đã bị tiêu diệt hết).
  const hasAliveThirdPartyLovers = alivePlayers.some((p) => {
    if (!p.loverPartnerUserId) return false;
    const partner = room.players.get(p.loverPartnerUserId);
    return Boolean(partner && partner.isAlive && isThirdPartyLoversCouple(room, p, partner));
  });

  if (hasAliveThirdPartyLovers) {
    return { hasWinner: false };
  }

  // 7. So sánh Phe Sói vs Phe Dân & Thế lực Solo đang sống
  const alivePackWolves = alivePlayers.filter(
    (p) => p.effectiveFaction === 'WEREWOLF' && p.roleId !== 'lone_wolf',
  );
  const aliveLoneWolves = alivePlayers.filter(
    (p) => p.roleId === 'lone_wolf' && p.effectiveFaction === 'SOLO',
  );
  const aliveWolves = alivePlayers.filter(
    (p) => p.effectiveFaction === 'WEREWOLF' || p.roleId === 'lone_wolf',
  );
  const aliveNonWolves = alivePlayers.filter(
    (p) => p.effectiveFaction !== 'WEREWOLF' && p.roleId !== 'lone_wolf',
  );
  const aliveSoloThreats = alivePlayers.filter(
    (p) => p.roleId && SOLO_KILLER_ROLES.has(p.roleId),
  );
  const aliveOtherSoloThreats = aliveSoloThreats.filter((p) => p.roleId !== 'lone_wolf');

  if (
    aliveLoneWolves.length === 1 &&
    alivePackWolves.length === 0 &&
    aliveOtherSoloThreats.length === 0 &&
    aliveNonWolves.length <= 1
  ) {
    const lone = aliveLoneWolves[0]!;
    return {
      hasWinner: true,
      winningFaction: 'SOLO',
      reason: `${lone.displayName} (Sói Cô Độc) đã tiêu diệt toàn bộ bầy Sói khác và đánh bại phe Dân để chiến thắng độc lập!`,
      winnerUserIds: [lone.userId],
    };
  }

  if (aliveWolves.length === 0 && aliveSoloThreats.length === 0) {
    const villagerWinners = allPlayers
      .filter((p) => p.effectiveFaction === 'VILLAGER' && !isPlayerInThirdPartyLovers(room, p))
      .map((p) => p.userId);
    return {
      hasWinner: true,
      winningFaction: 'VILLAGER',
      reason: 'Toàn bộ Ma Sói và thế lực hắc ám đã bị tiêu diệt. Phe Dân Làng chiến thắng!',
      winnerUserIds: villagerWinners,
    };
  }

  if (
    aliveWolves.length > 0 &&
    aliveWolves.length >= aliveNonWolves.length &&
    aliveSoloThreats.length === 0
  ) {
    const wolfWinners = allPlayers
      .filter((p) => p.effectiveFaction === 'WEREWOLF' && !isPlayerInThirdPartyLovers(room, p))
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
