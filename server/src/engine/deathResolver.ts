import { ROLE_MAP, type DeathCause } from '../../../shared/index';
import type { InternalRoomState } from '../rooms/types';
import { voiceController } from '../voice/voiceController';
import { assignRoleToPlayer } from './roleDealer';

export type { DeathCause };

let deathSeqCounter = 0;

export interface DeathEventInput {
  userId: string;
  cause: DeathCause;
}

export interface DeathContextFlags {
  protectedUserIds?: Set<string>;
  jailedUserIds?: Set<string>;
  guardianWolfProtectedIds?: Set<string>;
  witchHealedWolfVictim?: boolean;
  witchHealedUserIds?: Set<string>;
  silverPowderTonight?: boolean;
  berserkPierce?: boolean;
  kittenInfect?: boolean;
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
  const guardianWolfSet = flags.guardianWolfProtectedIds ?? new Set<string>();
  const witchHealedSet = flags.witchHealedUserIds ?? new Set<string>();
  let kittenInfectUsed = false;

  while (queue.length > 0) {
    const evt = queue.shift()!;
    const player = room.players.get(evt.userId);
    if (!player || player.isSpectatorModerator || player.isSpectator || !player.isAlive) continue;

    // Bảo vệ Sói Hộ Vệ cho đồng đội trước đòn ban đêm
    if (evt.cause !== 'lynch' && guardianWolfSet.has(player.userId)) {
      continue;
    }

    // Phù Thủy dùng Bình Cứu cho nạn nhân chết trực tiếp trong đêm
    if (
      evt.cause !== 'lynch' &&
      evt.cause !== 'lover_suicide' &&
      evt.cause !== 'hunter_shot' &&
      evt.cause !== 'revenge_link' &&
      witchHealedSet.has(player.userId)
    ) {
      continue;
    }

    if (evt.cause === 'wolf_bite') {
      if (flags.silverPowderTonight || flags.witchHealedWolfVictim) {
        continue;
      }
      if (jailedSet.has(player.userId)) {
        continue;
      }
      if (!flags.berserkPierce && protectedSet.has(player.userId)) {
        continue;
      }

      // Sát Nhân Hàng Loạt miễn nhiễm bị Sói cắn trực tiếp
      if (player.roleId === 'serial_killer') {
        continue;
      }

      // Lực Sĩ chịu đòn Sói cắn sống thêm 1 ngày
      if (player.roleId === 'tough_guy' && !player.pendingDelayedDeathNight) {
        player.pendingDelayedDeathNight = room.dayNumber + 1;
        player.privateNotices.push('💪 Bạn đã bị Sói cắn trúng nhưng sức mạnh Lực Sĩ giúp bạn trụ thêm 1 ngày!');
        continue;
      }

      // Già Làng chịu 1 lần cắn đầu tiên
      if (player.roleId === 'elder' && player.elderExtraLife && !room.villagerSkillsDisabled) {
        player.elderExtraLife = false;
        elderLostLifeUserIds.push(player.userId);
        continue;
      }

      // Sói Mèo Con lây nhiễm thay vì giết
      if (flags.kittenInfect && !kittenInfectUsed) {
        kittenInfectUsed = true;
        player.effectiveFaction = 'WEREWOLF';
        player.nightChatGroup = 'werewolf';
        player.privateNotices.push('🐾 Bạn đã bị Sói Mèo Con lây nhiễm và trở thành Ma Sói!');
        turnedToWolfUserIds.push(player.userId);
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
        player.privateNotices.push('🐺 Bạn đã bị Sói cắn và thức tỉnh dòng máu Ma Sói!');
        turnedToWolfUserIds.push(player.userId);
        continue;
      }
    }

    // Chính thức tử vong
    player.isAlive = false;
    deathSeqCounter += 1;
    player.deathInfo = { cause: evt.cause, dayNumber: room.dayNumber, seq: deathSeqCounter };
    deadUserIds.push(player.userId);
    voiceController.forceOffMic(room, player.userId, 'dead');

    if (evt.cause === 'lover_suicide') {
      announcements.push(`💔 ${player.displayName} đã tự vẫn theo người yêu.`);
    } else if (evt.cause === 'lynch') {
      announcements.push(`⚖️ ${player.displayName} đã bị cả làng bỏ phiếu treo cổ.`);
    } else if (evt.cause === 'hunter_shot') {
      announcements.push(`🔫 ${player.displayName} đã trúng phát súng cuối cùng của Thợ Săn.`);
    } else if (evt.cause === 'gunner_shot') {
      announcements.push(`🎯 ${player.displayName} đã bị Xạ Thủ bắn hạ công khai!`);
    } else if (evt.cause === 'priest_water') {
      announcements.push(`✝️ ${player.displayName} đã gục ngã bởi Nước Thánh!`);
    } else if (evt.cause === 'revenge_link') {
      announcements.push(`⚔️ ${player.displayName} bị kéo chết theo lời thề báo thù.`);
    } else {
      announcements.push(`💀 ${player.displayName} đã ngã xuống.`);
    }

    // Kiểm tra nếu mục tiêu của Thợ Săn Người chết không phải do bị treo cổ -> chuyển thành Thằng Ngố
    if (evt.cause !== 'lynch') {
      for (const p of room.players.values()) {
        if (p.isAlive && p.roleId === 'headhunter' && p.headhunterTargetUserId === player.userId) {
          assignRoleToPlayer(p, 'fool');
          p.privateNotices.push('🃏 Mục tiêu của bạn đã chết không do treo cổ — bạn trở thành Thằng Ngố!');
        }
      }
    }

    // Tiên Tri chết -> Tiên Tri Tập Sự kế thừa
    if (player.roleId === 'seer') {
      for (const p of room.players.values()) {
        if (p.isAlive && p.roleId === 'apprentice_seer') {
          assignRoleToPlayer(p, 'seer');
          p.privateNotices.push('🔮 Tiên Tri đã ngã xuống! Bạn chính thức kế thừa năng lực Tiên Tri.');
          announcements.push('🔮 Một Tiên Tri mới đã thức tỉnh trong làng...');
          break;
        }
      }
    }

    // Sói Con chết -> đêm sau Sói cắn 2 người
    if (player.roleId === 'wolf_cub') {
      room.wolfDoubleKillTonight = true;
      announcements.push('🐺 Sói Con đã ngã xuống! Đêm tới bầy Sói được phép cắn 2 người.');
    }

    // Già Làng bị treo cổ -> Phe Dân mất kỹ năng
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

    // Cậu Bé Miệng Bự chết -> lộ vai trò người được đánh dấu
    if (player.roleId === 'loudmouth' && player.markedTargetUserId) {
      const marked = room.players.get(player.markedTargetUserId);
      if (marked && marked.roleId) {
        const rName = ROLE_MAP[marked.roleId]?.name ?? marked.roleId;
        announcements.push(`📢 Cậu Bé Miệng Bự hét lên trước khi chết: ${marked.displayName} chính là ${rName}!`);
      }
    }

    // Người Khai Mệnh chết -> tiết lộ phe người được đánh dấu
    if (player.roleId === 'oracle' && player.markedTargetUserId) {
      const marked = room.players.get(player.markedTargetUserId);
      if (marked) {
        const factionLabel =
          marked.effectiveFaction === 'WEREWOLF'
            ? 'Phe Ma Sói'
            : marked.effectiveFaction === 'SOLO'
              ? 'Phe Độc Lập'
              : 'Phe Dân Làng';
        announcements.push(`🕯️ Người Khai Mệnh tiết lộ: ${marked.displayName} thuộc ${factionLabel}!`);
      }
    }

    // Kẻ Báo Thù & Sói Trẻ chết -> kéo theo mục tiêu đã đánh dấu
    if ((player.roleId === 'avenger' || player.roleId === 'young_wolf') && player.markedTargetUserId) {
      const marked = room.players.get(player.markedTargetUserId);
      if (marked && marked.isAlive) {
        queue.push({ userId: marked.userId, cause: 'revenge_link' });
      }
    }

    // Thợ Săn chết -> bắn kéo theo mục tiêu đã ngắm từ ban đêm
    if (player.roleId === 'hunter' && player.markedTargetUserId) {
      const poisonAllowed = Boolean(room.settings.roleRules.hunter_poison_trigger);
      const canTrigger = evt.cause !== 'witch_poison' || poisonAllowed;
      if (canTrigger && !room.villagerSkillsDisabled) {
        const marked = room.players.get(player.markedTargetUserId);
        if (marked && marked.isAlive) {
          queue.push({ userId: marked.userId, cause: 'hunter_shot' });
        }
      }
    }

    // Cặp Đôi tự vẫn theo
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
