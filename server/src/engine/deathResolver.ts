import type { InternalRoomState } from '../rooms/types';
import { voiceController } from '../voice/voiceController';

export type DeathCause =
  | 'wolf_bite'
  | 'witch_poison'
  | 'hunter_shot'
  | 'lynch'
  | 'white_wolf'
  | 'lover_suicide';

export interface DeathEventInput {
  userId: string;
  cause: DeathCause;
}

export interface DeathContextFlags {
  protectedUserIds?: Set<string>;
  jailedUserIds?: Set<string>;
  witchHealedWolfVictim?: boolean;
}

export interface DeathResolutionResult {
  deadUserIds: string[];
  turnedToWolfUserIds: string[];
  elderLostLifeUserIds: string[];
  pendingHunterUserIds: string[];
  announcements: string[];
}

export function resolveDeaths(
  room: InternalRoomState,
  initialEvents: DeathEventInput[],
  flags: DeathContextFlags = {},
): DeathResolutionResult {
  const queue: DeathEventInput[] = [...initialEvents];
  const deadUserIds: string[] = [];
  const turnedToWolfUserIds: string[] = [];
  const elderLostLifeUserIds: string[] = [];
  const pendingHunterUserIds: string[] = [];
  const announcements: string[] = [];

  const protectedSet = flags.protectedUserIds ?? new Set<string>();
  const jailedSet = flags.jailedUserIds ?? new Set<string>();

  while (queue.length > 0) {
    const evt = queue.shift()!;
    const player = room.players.get(evt.userId);
    if (!player || player.isSpectatorModerator || !player.isAlive) continue;

    // Kiểm tra bảo vệ & cơ chế sống sót khi bị Sói cắn
    if (evt.cause === 'wolf_bite') {
      if (flags.witchHealedWolfVictim) {
        continue;
      }
      if (protectedSet.has(player.userId) || jailedSet.has(player.userId)) {
        continue;
      }

      // Già Làng chịu 1 lần cắn đầu tiên
      if (player.roleId === 'elder' && player.elderExtraLife && !room.villagerSkillsDisabled) {
        player.elderExtraLife = false;
        elderLostLifeUserIds.push(player.userId);
        continue;
      }

      // Bán Sói / Sói Nguyền hóa Sói khi bị cắn
      if (
        player.roleId === 'cursed_wolf' &&
        player.effectiveFaction === 'VILLAGER' &&
        room.settings.roleRules.cursed_wolf_mode !== 'choose_night_1'
      ) {
        player.effectiveFaction = 'WEREWOLF';
        player.nightChatGroup = 'werewolf';
        turnedToWolfUserIds.push(player.userId);
        continue;
      }
    }

    // Chính thức tử vong
    player.isAlive = false;
    deadUserIds.push(player.userId);
    voiceController.forceOffMic(room, player.userId, 'dead');

    if (evt.cause === 'lover_suicide') {
      announcements.push(`💔 ${player.displayName} đã tự vẫn theo người yêu.`);
    } else if (evt.cause === 'lynch') {
      announcements.push(`⚖️ ${player.displayName} đã bị cả làng bỏ phiếu treo cổ.`);
    } else if (evt.cause === 'hunter_shot') {
      announcements.push(`🔫 ${player.displayName} đã trúng phát súng cuối cùng của Thợ Săn.`);
    } else {
      announcements.push(`💀 ${player.displayName} đã ngã xuống.`);
    }

    // Sói Con chết -> đêm sau bầy Sói cắn 2 người
    if (player.roleId === 'wolf_cub') {
      room.wolfDoubleKillTonight = true;
      announcements.push('🐺 Sói Con đã ngã xuống! Đêm tới bầy Sói được phép cắn 2 người.');
    }

    // Già Làng bị Dân treo cổ -> Phe Dân mất kỹ năng
    if (
      player.roleId === 'elder' &&
      evt.cause === 'lynch' &&
      room.settings.roleRules.elder_lynch_lose_skills
    ) {
      room.villagerSkillsDisabled = true;
      announcements.push(
        '🕯️ Làng đã treo cổ nhầm Già Làng! Toàn bộ vai trò chức năng Phe Dân mất năng lực.',
      );
    }

    // Kích hoạt Thợ Săn bắn kéo theo
    if (player.roleId === 'hunter') {
      const poisonAllowed = Boolean(room.settings.roleRules.hunter_poison_trigger);
      const canTrigger = evt.cause !== 'witch_poison' || poisonAllowed;
      if (canTrigger && !room.villagerSkillsDisabled) {
        pendingHunterUserIds.push(player.userId);
      }
    }

    // Chết dây chuyền Cặp Đôi (Lovers)
    if (player.loverPartnerUserId) {
      const partner = room.players.get(player.loverPartnerUserId);
      if (partner && partner.isAlive) {
        queue.push({ userId: partner.userId, cause: 'lover_suicide' });
      }
    }
  }

  return {
    deadUserIds,
    turnedToWolfUserIds,
    elderLostLifeUserIds,
    pendingHunterUserIds,
    announcements,
  };
}
