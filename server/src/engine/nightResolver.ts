import { ROLE_MAP, type SeerVerdict } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';
import type { DeathEventInput } from './deathResolver';
import { assignRoleToPlayer } from './roleDealer';

export interface NightMainEffectsResult {
  protectedUserIds: Set<string>;
  jailedUserIds: Set<string>;
  guardianWolfProtectedIds: Set<string>;
  extraDeaths: DeathEventInput[];
  revivedNames: string[];
  extraAnnouncements: string[];
  infectedWolfVictim: boolean;
}

function getEffectiveSeerFactionLabel(
  room: InternalRoomState,
  target: InternalPlayerState,
): string {
  const roleDef = target.roleId ? ROLE_MAP[target.roleId] : undefined;
  if (room.settings.roleRules.seer_reveal_mode === 'exact_role') {
    if (target.shamanFramedTonight) return 'Vai trò: Ma Sói Thường';
    if (target.roleId === 'hidden_wolf') return 'Vai trò: Dân Làng';
    return `Vai trò: ${roleDef?.name ?? target.roleId}`;
  }

  if (target.shamanFramedTonight) return 'Phe Ma Sói';
  if (target.roleId === 'hidden_wolf') return 'Phe Dân Làng';
  if (target.effectiveFaction === 'WEREWOLF' || target.roleId === 'lone_wolf') {
    return 'Phe Ma Sói';
  }
  if (target.effectiveFaction === 'SOLO') {
    return 'Phe Độc Lập / Solo';
  }
  return 'Phe Dân Làng';
}

/** Kết quả soi dạng có cấu trúc (cùng logic với nhãn ở trên) để client hiện hiệu ứng 👍/👎 */
function getSeerVerdict(target: InternalPlayerState): SeerVerdict {
  if (target.shamanFramedTonight) return 'wolf';
  if (target.roleId === 'hidden_wolf') return 'villager';
  if (target.effectiveFaction === 'WEREWOLF' || target.roleId === 'lone_wolf') return 'wolf';
  if (target.effectiveFaction === 'SOLO') return 'solo';
  return 'villager';
}

function consumeCharge(player: InternalPlayerState, key: string): boolean {
  const left = player.roleCharges[key] ?? 0;
  if (left <= 0) return false;
  player.roleCharges[key] = left - 1;
  return true;
}

export function resolveNightMainEffects(room: InternalRoomState): NightMainEffectsResult {
  const protectedUserIds = new Set<string>();
  const jailedUserIds = new Set<string>();
  const guardianWolfProtectedIds = new Set<string>();
  const extraDeaths: DeathEventInput[] = [];
  const revivedNames: string[] = [];
  const extraAnnouncements: string[] = [];
  let infectedWolfVictim = false;

  // Stage 1: Khống chế & Nhiễu (Quản Ngục, Sói Ác Mộng, Sói Nguyền Rủa, Sói Pháp Sư, Pháp Sư Câm)
  for (const p of room.players.values()) {
    if (!p.isAlive || p.isSpectatorModerator) continue;

    if (p.roleId === 'jailer' && p.jailTargetUserId) {
      jailedUserIds.add(p.jailTargetUserId);
      const prisoner = room.players.get(p.jailTargetUserId);
      if (prisoner) prisoner.isNightBlocked = true;
      if (p.nightActionMode === 'jail_execute' && consumeCharge(p, 'execute')) {
        extraDeaths.push({ userId: p.jailTargetUserId, cause: 'jailer_execute' });
      }
    }

    if (p.roleId === 'nightmare_wolf' && p.nightActionMode === 'nightmare' && p.nightSelectedTargets[0]) {
      if (consumeCharge(p, 'nightmare')) {
        const target = room.players.get(p.nightSelectedTargets[0]);
        if (target) {
          target.isNightBlocked = true;
          target.privateNotices.push('💤 Bạn đã gặp ác mộng và mất kỹ năng đêm nay.');
        }
      }
    }

    if (p.roleId === 'curse_caster_wolf' && p.nightActionMode === 'curse_block' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target) {
        target.isNightBlocked = true;
        target.privateNotices.push('🕸️ Bạn bị Sói Nguyền Rủa khóa năng lực đêm nay.');
      }
    }

    if (p.roleId === 'wolf_shaman' && p.nightActionMode === 'shaman_frame' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target) target.shamanFramedTonight = true;
    }

    if (p.roleId === 'spellcaster' && !p.isNightBlocked && !room.villagerSkillsDisabled && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target) {
        target.isSilencedToday = true;
        target.privateNotices.push('🤫 Bạn bị Pháp Sư Câm khóa mõm trong ngày hôm nay.');
      }
    }

    if (p.roleId === 'hacker' && !p.isNightBlocked && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target && target.isAlive) {
        target.isSilencedToday = true;
        target.pendingDelayedDeathNight = room.dayNumber + 1;
        target.privateNotices.push('💻 Hệ thống của bạn đã bị Tin Tặc xâm nhập!');
      }
    }
  }

  // Stage 2: Bảo vệ, Đặt bẫy, Thăm nhà, Đánh dấu & Điều tra
  for (const p of room.players.values()) {
    if (!p.isAlive || p.isSpectatorModerator) continue;

    const isBlocked = p.isNightBlocked || (room.villagerSkillsDisabled && p.effectiveFaction === 'VILLAGER');
    if (isBlocked) {
      if (p.roleId === 'bodyguard') p.protectedLastNightUserId = null;
      continue;
    }

    const targetId = p.nightSelectedTargets[0];
    const target = targetId ? room.players.get(targetId) : undefined;

    if (p.roleId === 'bodyguard' && targetId) {
      protectedUserIds.add(targetId);
      p.protectedLastNightUserId = targetId;
    } else if (p.roleId === 'doctor' && targetId) {
      protectedUserIds.add(targetId);
    } else if (
      (p.roleId === 'night_watchman' || p.roleId === 'butcher') &&
      targetId &&
      consumeCharge(p, 'protect')
    ) {
      protectedUserIds.add(targetId);
    } else if (p.roleId === 'guardian_wolf' && p.nightActionMode === 'guardian_wolf_protect' && targetId) {
      guardianWolfProtectedIds.add(targetId);
    } else if (p.roleId === 'beast_hunter' && targetId) {
      p.trapTargetUserId = targetId;
    } else if (p.roleId === 'prostitute' && target) {
      p.visitingTargetUserId = target.userId;
      // Kỹ Nữ tự bảo vệ nhà mình (cắn vào nhà Kỹ Nữ sẽ trượt), nhưng nếu ngủ nhờ nhà Sói -> chết!
      protectedUserIds.add(p.userId);
      if (target.effectiveFaction === 'WEREWOLF' || target.roleId === 'lone_wolf') {
        extraDeaths.push({ userId: p.userId, cause: 'wolf_bite' });
      }
    } else if (p.roleId === 'seer' && target) {
      const label = getEffectiveSeerFactionLabel(room, target);
      p.seerHistory.push({
        night: room.dayNumber,
        targetUserId: target.userId,
        resultLabel: label,
        verdict: getSeerVerdict(target),
      });
    } else if (p.roleId === 'fortune_teller' && target) {
      const aura =
        target.effectiveFaction === 'VILLAGER'
          ? 'Hào quang Thiện'
          : target.effectiveFaction === 'WEREWOLF'
            ? 'Hào quang Ác'
            : 'Hào quang Không Rõ';
      p.seerHistory.push({ night: room.dayNumber, targetUserId: target.userId, resultLabel: aura });
    } else if (p.roleId === 'sheriff' && target) {
      const suspicious =
        target.effectiveFaction === 'WEREWOLF' ||
        target.roleId === 'serial_killer' ||
        target.roleId === 'arsonist' ||
        target.roleId === 'cannibal';
      p.seerHistory.push({
        night: room.dayNumber,
        targetUserId: target.userId,
        resultLabel: suspicious ? 'Có dấu vết khả nghi!' : 'Bình thường',
      });
    } else if (p.roleId === 'detective' && p.nightSelectedTargets.length === 2) {
      const t1 = room.players.get(p.nightSelectedTargets[0]!);
      const t2 = room.players.get(p.nightSelectedTargets[1]!);
      if (t1 && t2) {
        const same = t1.effectiveFaction === t2.effectiveFaction;
        p.privateNotices.push(
          `🔍 Đêm ${room.dayNumber}: ${t1.displayName} và ${t2.displayName} ${
            same ? 'CÙNG PHE' : 'KHÁC PHE'
          }.`,
        );
      }
    } else if (p.roleId === 'wolf_seer' && p.nightActionMode === 'wolf_seer_inspect' && target) {
      const roleName = target.roleId ? (ROLE_MAP[target.roleId]?.name ?? target.roleId) : 'Không rõ';
      p.seerHistory.push({
        night: room.dayNumber,
        targetUserId: target.userId,
        resultLabel: `Vai trò thật: ${roleName}`,
      });
    } else if (p.roleId === 'santa' && target) {
      if (target.effectiveFaction === 'VILLAGER') {
        protectedUserIds.add(target.userId);
        p.privateNotices.push(`🎅 Đêm ${room.dayNumber}: ${target.displayName} là người ngoan (đã tặng quà bảo vệ).`);
      } else {
        p.privateNotices.push(`🎅 Đêm ${room.dayNumber}: ${target.displayName} nhận than đen!`);
      }
    } else if (
      (p.roleId === 'hunter' ||
        p.roleId === 'loudmouth' ||
        p.roleId === 'avenger' ||
        p.roleId === 'oracle' ||
        (p.roleId === 'young_wolf' && p.nightActionMode === 'mark_revenge')) &&
      targetId
    ) {
      p.markedTargetUserId = targetId;
    } else if (p.roleId === 'hunter' && !targetId) {
      p.markedTargetUserId = null;
    } else if (p.roleId === 'priest' && p.nightActionMode === 'holy_water' && target && consumeCharge(p, 'holy_water')) {
      if (target.effectiveFaction === 'WEREWOLF' || target.roleId === 'lone_wolf') {
        extraDeaths.push({ userId: target.userId, cause: 'priest_water' });
      } else {
        extraDeaths.push({ userId: p.userId, cause: 'priest_water' });
      }
    } else if (p.roleId === 'medium' && p.nightActionMode === 'revive' && target && !target.isAlive && consumeCharge(p, 'revive')) {
      target.isAlive = true;
      revivedNames.push(target.displayName);
      extraAnnouncements.push(`✨ Thầy Đồng đã hồi sinh ${target.displayName} trở lại bàn chơi!`);
    } else if (p.roleId === 'little_girl' && p.nightActionMode === 'peek' && room.settings.roleRules.little_girl_peek_risk) {
      if (Math.random() < 0.25) {
        p.privateNotices.push('👀 Bạn lỡ tạo tiếng động khi hé mắt nhìn Sói!');
        extraAnnouncements.push('⚠️ Có tiếng bước chân lộ ra gần hang Sói đêm qua...');
      }
    }
  }

  // Stage 3: Sói biến thể & Solo tấn công / lây nhiễm / thôi miên
  for (const p of room.players.values()) {
    if (!p.isAlive || p.isSpectatorModerator || p.isNightBlocked) continue;

    if (p.roleId === 'berserk_wolf' && p.nightActionMode === 'berserk_bite' && consumeCharge(p, 'berserk')) {
      room.berserkActiveTonight = true;
    }
    if (p.roleId === 'kitten_wolf' && p.nightActionMode === 'kitten_infect' && consumeCharge(p, 'infect')) {
      room.kittenInfectTonight = true;
      infectedWolfVictim = true;
    }

    if (p.roleId === 'pied_piper') {
      for (const tid of p.nightSelectedTargets) {
        const target = room.players.get(tid);
        if (target && target.isAlive) target.isHypnotized = true;
      }
    }

    if (p.roleId === 'serial_killer' && p.nightSelectedTargets[0]) {
      extraDeaths.push({ userId: p.nightSelectedTargets[0], cause: 'solo_kill' });
    }

    if (p.roleId === 'arsonist') {
      if (p.nightActionMode === 'ignite') {
        for (const target of room.players.values()) {
          if (target.isAlive && target.dousedByArsonist) {
            extraDeaths.push({ userId: target.userId, cause: 'solo_kill' });
          }
        }
      } else {
        for (const tid of p.nightSelectedTargets) {
          const target = room.players.get(tid);
          if (target) target.dousedByArsonist = true;
        }
      }
    }

    if (p.roleId === 'bomber' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target && target.isAlive && !target.bombedExplodesOnNight) {
        target.bombedExplodesOnNight = room.dayNumber + 1;
      }
    }

    if (p.roleId === 'cannibal') {
      if (p.nightActionMode === 'starve') {
        p.cannibalHungerStacks = Math.min(3, p.cannibalHungerStacks + 1);
      } else if (p.nightSelectedTargets.length > 0) {
        for (const tid of p.nightSelectedTargets) {
          extraDeaths.push({ userId: tid, cause: 'solo_kill' });
        }
        p.cannibalHungerStacks = 0;
      }
    }

    if (p.roleId === 'zombie' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target && target.isAlive) {
        target.isZombie = true;
        target.effectiveFaction = 'SOLO';
        target.nightChatGroup = 'zombie';
        target.privateNotices.push('🧟 Bạn đã bị Xác Sống lây nhiễm và gia nhập bầy Xác Sống!');
      }
    }

    if (p.roleId === 'cult_leader' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target && target.isAlive) {
        if (target.effectiveFaction === 'WEREWOLF' || target.roleId === 'lone_wolf') {
          extraDeaths.push({ userId: p.userId, cause: 'wolf_bite' });
        } else {
          target.isCultMember = true;
          target.effectiveFaction = 'SOLO';
          target.nightChatGroup = 'cult';
          target.privateNotices.push('🕯️ Bạn đã được Giáo Chủ cải đạo gia nhập Giáo Phái!');
        }
      }
    }

    if (p.roleId === 'bandit' && p.nightSelectedTargets[0]) {
      const target = room.players.get(p.nightSelectedTargets[0]);
      if (target && target.isAlive) {
        if (p.nightActionMode === 'bandit_kill') {
          extraDeaths.push({ userId: target.userId, cause: 'solo_kill' });
        } else {
          target.isBanditAccomplice = true;
          target.effectiveFaction = 'SOLO';
          target.privateNotices.push('🗡️ Bạn đã trở thành Đồng Phạm của Côn Đồ!');
        }
      }
    }

    if (p.roleId === 'illusionist') {
      if (p.nightActionMode === 'detonate_illusion') {
        for (const target of room.players.values()) {
          if (target.isAlive && target.illusionedByIllusionist) {
            extraDeaths.push({ userId: target.userId, cause: 'solo_kill' });
          }
        }
      } else if (p.nightSelectedTargets[0]) {
        const target = room.players.get(p.nightSelectedTargets[0]);
        if (target) target.illusionedByIllusionist = true;
      }
    }

    if (p.roleId === 'shapeshifter_wolf' && p.nightSelectedTargets[0]) {
      const deadTarget = room.players.get(p.nightSelectedTargets[0]);
      if (deadTarget && !deadTarget.isAlive && !deadTarget.isSpectator && !deadTarget.isSpectatorModerator && deadTarget.roleId) {
        const copiedRole = deadTarget.roleId;
        assignRoleToPlayer(p, copiedRole);
        p.effectiveFaction = 'SOLO';
        p.privateNotices.push(`🎭 Bạn đã hóa hình thành ${ROLE_MAP[copiedRole]?.name ?? copiedRole}!`);
      }
    }
  }

  // Nổ bom hẹn giờ & Chết trễ (Bomber, Hacker, Tough Guy)
  for (const p of room.players.values()) {
    if (!p.isAlive || p.isSpectatorModerator) continue;
    if (p.bombedExplodesOnNight === room.dayNumber) {
      p.bombedExplodesOnNight = null;
      extraDeaths.push({ userId: p.userId, cause: 'solo_kill' });
    }
    if (p.pendingDelayedDeathNight === room.dayNumber) {
      p.pendingDelayedDeathNight = null;
      extraDeaths.push({ userId: p.userId, cause: 'delayed_effect' });
    }
  }

  // Nếu có Kỹ Nữ ngủ nhờ nhà nạn nhân sắp bị Sói cắn -> Kỹ Nữ chết theo
  if (room.pendingWolfVictimId) {
    for (const p of room.players.values()) {
      if (p.isAlive && p.roleId === 'prostitute' && p.visitingTargetUserId === room.pendingWolfVictimId) {
        extraDeaths.push({ userId: p.userId, cause: 'wolf_bite' });
      }
    }
  }

  // Bẫy Thợ Săn Quái Thú (Beast Hunter)
  if (room.pendingWolfVictimId && !room.silverPowderTonight) {
    const trapper = Array.from(room.players.values()).find(
      (p) => p.isAlive && p.roleId === 'beast_hunter' && p.trapTargetUserId === room.pendingWolfVictimId,
    );
    if (trapper) {
      const aliveWolves = Array.from(room.players.values()).filter(
        (w) => w.isAlive && w.effectiveFaction === 'WEREWOLF',
      );
      const weakestWolf = aliveWolves[aliveWolves.length - 1];
      if (weakestWolf) {
        protectedUserIds.add(room.pendingWolfVictimId);
        extraDeaths.push({ userId: weakestWolf.userId, cause: 'trap_kill' });
        extraAnnouncements.push('🪤 Bẫy Thợ Săn Quái Thú đã sập trúng một con Sói!');
      }
    }
  }

  return {
    protectedUserIds,
    jailedUserIds,
    guardianWolfProtectedIds,
    extraDeaths,
    revivedNames,
    extraAnnouncements,
    infectedWolfVictim,
  };
}
