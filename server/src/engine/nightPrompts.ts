import type { NightActionPrompt } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

export function buildNightPromptForPlayer(
  room: InternalRoomState,
  player: InternalPlayerState,
): NightActionPrompt | null {
  if (player.isSpectatorModerator || !player.isAlive || !player.roleId) {
    return null;
  }

  // Người bị Quản Ngục giam không thể dùng kỹ năng ban đêm
  if (player.jailedByUserId && room.phase !== 'NIGHT_SETUP') {
    return null;
  }

  const alivePlayers = Array.from(room.players.values()).filter(
    (p) => !p.isSpectatorModerator && p.isAlive,
  );
  const otherAliveIds = alivePlayers
    .filter((p) => p.userId !== player.userId)
    .map((p) => p.userId);
  const allAliveIds = alivePlayers.map((p) => p.userId);

  // Pha Setup Đêm 1
  if (room.phase === 'NIGHT_SETUP') {
    if (player.roleId === 'cupid') {
      const allowSelf = Boolean(room.settings.roleRules.cupid_self_couple);
      return {
        roleId: 'cupid',
        title: 'Thần Tình Yêu — Ghép Đôi',
        instruction: 'Chọn 2 người chơi để ghép thành Cặp Đôi sinh tử.',
        actionType: 'select_two',
        validTargetIds: allowSelf ? allAliveIds : otherAliveIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (
      player.roleId === 'cursed_wolf' &&
      room.settings.roleRules.cursed_wolf_mode === 'choose_night_1'
    ) {
      return {
        roleId: 'cursed_wolf',
        title: 'Bán Sói — Chọn Phe',
        instruction: 'Chọn đứng về Phe Dân Làng hoặc Phe Ma Sói trong trận này.',
        actionType: 'choose_faction',
        validTargetIds: [],
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (player.roleId === 'robber') {
      return {
        roleId: 'robber',
        title: 'Ăn Trộm — Hoán Đổi Vai Trò',
        instruction: 'Chọn 1 người chơi để tráo vai trò (hoặc bỏ qua để giữ nguyên).',
        actionType: 'select_one',
        validTargetIds: otherAliveIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    return null;
  }

  // Pha Đêm Chính
  if (room.phase === 'NIGHT_MAIN') {
    const isVillagerDisabled =
      room.villagerSkillsDisabled && player.effectiveFaction === 'VILLAGER';

    if (player.effectiveFaction === 'WEREWOLF' || player.roleId === 'white_wolf') {
      // Sói Trắng ở đêm chẵn có thể giết thêm Sói, hoặc cùng Sói vote cắn Dân
      if (player.roleId === 'white_wolf' && room.dayNumber >= 2 && room.dayNumber % 2 === 0) {
        const wolfIds = alivePlayers
          .filter((p) => p.userId !== player.userId && p.effectiveFaction === 'WEREWOLF')
          .map((p) => p.userId);
        return {
          roleId: 'white_wolf',
          title: 'Người Sói Trắng — Săn Sói (Đêm Chẵn)',
          instruction:
            'Bạn có thể chọn 1 người ngoài bầy để cắn cùng Sói, hoặc chọn 1 con Sói để ăn thịt riêng.',
          actionType: 'wolf_vote',
          validTargetIds: Array.from(new Set([...otherAliveIds, ...wolfIds])),
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }

      const nonWolfIds = alivePlayers
        .filter((p) => p.effectiveFaction !== 'WEREWOLF' && p.roleId !== 'white_wolf')
        .map((p) => p.userId);

      return {
        roleId: player.roleId,
        title: room.wolfDoubleKillTonight
          ? 'Bầy Ma Sói — Sói Con Báo Thù (Cắn tối đa 2 người)'
          : 'Bầy Ma Sói — Chọn Nạn Nhân',
        instruction: room.wolfDoubleKillTonight
          ? 'Đêm nay bầy Sói được chọn tối đa 2 mục tiêu để cắn.'
          : 'Thảo luận ở kênh Sói và bỏ phiếu chọn 1 nạn nhân để cắn.',
        actionType: room.wolfDoubleKillTonight ? 'select_two' : 'wolf_vote',
        validTargetIds: nonWolfIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (isVillagerDisabled) {
      return null;
    }

    if (player.roleId === 'seer') {
      return {
        roleId: 'seer',
        title: 'Tiên Tri — Soi Thân Phận',
        instruction: 'Chọn 1 người chơi để kiểm tra phe/vai trò của họ.',
        actionType: 'select_one',
        validTargetIds: otherAliveIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (player.roleId === 'bodyguard') {
      const allowSelf = Boolean(room.settings.roleRules.bodyguard_self_protect);
      const allowConsecutive = Boolean(room.settings.roleRules.bodyguard_consecutive);
      const validIds = alivePlayers
        .filter((p) => {
          if (!allowSelf && p.userId === player.userId) return false;
          if (!allowConsecutive && p.userId === player.protectedLastNightUserId) return false;
          return true;
        })
        .map((p) => p.userId);

      return {
        roleId: 'bodyguard',
        title: 'Bảo Vệ — Che Chở Đêm Nay',
        instruction: 'Chọn 1 người chơi để bảo vệ khỏi bị Sói cắn đêm nay.',
        actionType: 'select_one',
        validTargetIds: validIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (player.roleId === 'jailer') {
      return {
        roleId: 'jailer',
        title: 'Quản Ngục — Tống Giam & Thẩm Vấn',
        instruction:
          'Chọn 1 người chơi để tống giam (họ được bảo vệ khỏi Sói nhưng mất kỹ năng đêm, và bạn có thể chat 1vs1 với họ).',
        actionType: 'select_one',
        validTargetIds: otherAliveIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (player.roleId === 'pied_piper') {
      const unhypnotizedIds = alivePlayers
        .filter((p) => p.userId !== player.userId && !p.isHypnotized)
        .map((p) => p.userId);

      return {
        roleId: 'pied_piper',
        title: 'Kẻ Thổi Sáo — Thôi Miên',
        instruction: 'Chọn tối đa 2 người chơi chưa bị thôi miên để ru ngủ đêm nay.',
        actionType: unhypnotizedIds.length >= 2 ? 'select_two' : 'select_one',
        validTargetIds: unhypnotizedIds,
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    return null;
  }

  // Pha Phù Thủy (hậu Sói cắn)
  if (room.phase === 'NIGHT_WITCH') {
    if (player.roleId !== 'witch') return null;
    if (room.villagerSkillsDisabled) return null;
    if (!player.witchHealAvailable && !player.witchPoisonAvailable) return null;

    const canSeeVictim =
      player.witchHealAvailable || Boolean(room.settings.roleRules.witch_see_victim_when_empty);

    return {
      roleId: 'witch',
      title: 'Phù Thủy — Bình Cứu & Bình Độc',
      instruction:
        'Quyết định dùng Bình Cứu nạn nhân bị Sói cắn hoặc Bình Độc tiêu diệt 1 người chơi.',
      actionType: 'witch_decision',
      validTargetIds: otherAliveIds,
      bittenVictimId: canSeeVictim ? room.pendingWolfVictimId : null,
      canUseHeal:
        player.witchHealAvailable &&
        Boolean(room.pendingWolfVictimId) &&
        (room.pendingWolfVictimId !== player.userId ||
          Boolean(room.settings.roleRules.witch_self_heal)),
      canUsePoison: player.witchPoisonAvailable,
      alreadySubmitted: player.nightActionDone,
      selectedTargetIds: player.nightSelectedTargets,
    };
  }

  // Pha Thợ Săn kéo theo khi chết
  if (room.phase === 'HUNTER_SHOT' && room.pendingHunterUserId === player.userId) {
    return {
      roleId: 'hunter',
      title: 'Thợ Săn — Phát Bắn Cuối Cùng',
      instruction: 'Bạn vừa ngã xuống! Chọn 1 người chơi còn sống để bắn kéo theo.',
      actionType: 'select_one',
      validTargetIds: otherAliveIds,
      alreadySubmitted: false,
      selectedTargetIds: [],
    };
  }

  return null;
}
