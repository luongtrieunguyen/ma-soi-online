import { ROLE_CATALOG, ROLE_MAP, type FactionWinId } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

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
  // Đợt 1: Ưu tiên bốc từ các role core_wave_1 đã có engine đầy đủ trong nhóm tương ứng
  const corePool = ROLE_CATALOG.filter(
    (r) =>
      r.randomPoolCategory === category &&
      r.implementationTier === 'core_wave_1' &&
      !r.isRandomSlot,
  );
  if (corePool.length > 0) {
    const picked = corePool[Math.floor(Math.random() * corePool.length)];
    if (picked) return picked.id;
  }

  // Fallback nếu pool rỗng
  if (category === 'rww') return 'werewolf';
  if (category === 'rsv') return 'seer';
  if (category === 'rvt') return 'fool';
  if (category === 'rk') return 'white_wolf';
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
  player.votedForUserId = null;
  player.seerHistory = [];
  player.nightActionDone = false;
  player.nightSelectedTargets = [];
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
}

export function dealRolesToPlayers(room: InternalRoomState): void {
  const activePlayers = Array.from(room.players.values()).filter(
    (p) => !p.isSpectatorModerator,
  );
  const deck = buildDeckFromRoomSettings(room);

  activePlayers.forEach((player, index) => {
    const roleId = deck[index] ?? 'villager';
    assignRoleToPlayer(player, roleId);
  });
}
