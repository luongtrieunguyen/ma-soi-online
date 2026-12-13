import { ROLE_CATALOG, ROLE_MAP, type FactionWinId } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

const INITIAL_ROLE_CHARGES: Record<string, Record<string, number>> = {
  night_watchman: { protect: 3 },
  butcher: { protect: 6 },
  priest: { holy_water: 1 },
  medium: { revive: 1 },
  gunner: { bullet: 2 },
  flower_child: { save_lynch: 1 },
  pacifist: { cancel_lynch: 1 },
  blacksmith: { silver: 1 },
  nightmare_wolf: { nightmare: 2 },
  berserk_wolf: { berserk: 1 },
  shadow_wolf: { shadow: 1 },
  kitten_wolf: { infect: 1 },
  pacifist_wolf: { cancel_lynch: 1 },
  jailer: { execute: 1 },
};

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function resolveRandomRoleSlot(slotId: string): string {
  const category = slotId as 'rrv' | 'rsv' | 'rww' | 'rvt' | 'rk';
  const pool = ROLE_CATALOG.filter(
    (r) => r.randomPoolCategory === category && !r.isRandomSlot,
  );
  if (pool.length > 0) {
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) return picked.id;
  }

  if (category === 'rww') return 'werewolf';
  if (category === 'rsv') return 'seer';
  if (category === 'rvt') return 'fool';
  if (category === 'rk') return 'serial_killer';
  return 'villager';
}

export function buildDeckFromRoomSettings(room: InternalRoomState): string[] {
  const deck: string[] = [];
  for (const [roleId, count] of Object.entries(room.settings.roleCounts)) {
    if (!count || count <= 0) continue;
    const roleDef = ROLE_MAP[roleId];
    if (!roleDef) continue;

    for (let i = 0; i < count; i += 1) {
      if (roleDef.isRandomSlot) {
        deck.push(resolveRandomRoleSlot(roleId));
      } else {
        deck.push(roleId);
      }
    }
  }
  return shuffleArray(deck);
}

export function assignRoleToPlayer(
  player: InternalPlayerState,
  roleId: string,
): void {
  const roleDef = ROLE_MAP[roleId];
  const baseFaction: FactionWinId = roleDef?.baseWinFaction ?? 'VILLAGER';

  player.roleId = roleId;
  player.originalRoleId = roleId;
  player.effectiveFaction = baseFaction;
  player.nightChatGroup = roleDef?.nightChatGroup ?? null;
  player.isAlive = true;
  player.deathInfo = null;
  player.votedForUserId = null;
  player.seerHistory = [];
  player.privateNotices = [];
  player.nightActionDone = false;
  player.nightSelectedTargets = [];
  player.nightActionMode = null;
  player.loneWolfHuntTargetId = null;
  player.dayActionUsedToday = false;
  player.roleCharges = { ...(INITIAL_ROLE_CHARGES[roleId] ?? {}) };
  player.witchHealAvailable = roleId === 'witch';
  player.witchPoisonAvailable = roleId === 'witch';
  player.protectedLastNightUserId = null;
  player.jailTargetUserId = null;
  player.jailedByUserId = null;
  player.loverPartnerUserId = null;
  player.elderExtraLife = roleId === 'elder';
  player.isHypnotized = false;
  player.isSilencedToday = false;
  player.markedTargetUserId = null;
  player.isRevealedPublicly = false;
  player.isNightBlocked = false;
  player.shamanFramedTonight = false;
  player.pendingDelayedDeathNight = null;
  player.dousedByArsonist = false;
  player.bombedExplodesOnNight = null;
  player.isZombie = roleId === 'zombie';
  player.isCultMember = roleId === 'cult_leader';
  player.isBanditAccomplice = roleId === 'bandit';
  player.illusionedByIllusionist = false;
  player.headhunterTargetUserId = null;
  player.cannibalHungerStacks = 0;
  player.trapTargetUserId = null;
  player.copiedDeadRoleUserId = null;
  player.visitingTargetUserId = null;
}

export function dealRolesToPlayers(room: InternalRoomState): void {
  const activePlayers = Array.from(room.players.values()).filter(
    (p) => !p.isSpectatorModerator && !p.isSpectator,
  );
  const deck = buildDeckFromRoomSettings(room);

  activePlayers.forEach((player, index) => {
    const roleId = deck[index] ?? 'villager';
    assignRoleToPlayer(player, roleId);
  });

  // Giao mục tiêu bí mật cho Thợ Săn Người (Headhunter)
  const villagerCandidates = activePlayers.filter((p) => p.effectiveFaction === 'VILLAGER');
  for (const player of activePlayers) {
    if (player.roleId === 'headhunter') {
      const pool = villagerCandidates.filter((c) => c.userId !== player.userId);
      const fallbackPool = activePlayers.filter((c) => c.userId !== player.userId);
      const target =
        pool[Math.floor(Math.random() * pool.length)] ??
        fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
      if (target) {
        player.headhunterTargetUserId = target.userId;
        player.privateNotices.push(
          `🎯 Mục tiêu bí mật của bạn là ${target.displayName}. Hãy dẫn dắt làng treo cổ người này!`,
        );
      }
    }
  }
}
