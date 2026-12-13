import type { DayActionPrompt, NightActionPrompt } from '../../../shared/index';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

export function buildDayPromptForPlayer(
  room: InternalRoomState,
  player: InternalPlayerState,
): DayActionPrompt | null {
  if (player.isSpectatorModerator || player.isSpectator || !player.isAlive || !player.roleId) {
    return null;
  }
  if (room.phase !== 'DAY_SPEAKING' && room.phase !== 'DAY_VOTING') {
    return null;
  }
  if (room.villagerSkillsDisabled && player.effectiveFaction === 'VILLAGER') {
    return null;
  }

  const aliveOthers = Array.from(room.players.values())
    .filter((p) => !p.isSpectatorModerator && p.isAlive && p.userId !== player.userId)
    .map((p) => p.userId);
  const allAlive = Array.from(room.players.values())
    .filter((p) => !p.isSpectatorModerator && p.isAlive)
    .map((p) => p.userId);

  switch (player.roleId) {
    case 'gunner': {
      const bullets = player.roleCharges.bullet ?? 0;
      if (bullets <= 0 || room.phase !== 'DAY_SPEAKING') return null;
      return {
        roleId: 'gunner',
        title: `Xạ Thủ - Bắn công khai (còn ${bullets} đạn)`,
        instruction: 'Chọn 1 người chơi để bắn hạ ngay vào ban ngày (sẽ lộ danh tính Xạ Thủ).',
        actionKind: 'select_target',
        chargesLeft: bullets,
        validTargetIds: aliveOthers,
        alreadyUsedToday: player.dayActionUsedToday,
      };
    }
    case 'mayor': {
      if (player.isRevealedPublicly) return null;
      return {
        roleId: 'mayor',
        title: 'Thị Trưởng - Lật Thân Phận',
        instruction: 'Công khai vai trò Thị Trưởng để nhận 2 phiếu bầu mỗi ngày từ giờ về sau.',
        actionKind: 'activate_self',
        chargesLeft: 1,
        validTargetIds: [],
        alreadyUsedToday: false,
      };
    }
    case 'flower_child': {
      const left = player.roleCharges.save_lynch ?? 0;
      if (left <= 0) return null;
      return {
        roleId: 'flower_child',
        title: 'Hoa Bé Con - Bảo Vệ Khỏi Treo Cổ',
        instruction: 'Chọn 1 người chơi để bảo vệ miễn nhiễm bị treo cổ trong ngày hôm nay.',
        actionKind: 'select_target',
        chargesLeft: left,
        validTargetIds: allAlive,
        alreadyUsedToday: player.dayActionUsedToday,
      };
    }
    case 'pacifist':
    case 'pacifist_wolf': {
      const left = player.roleCharges.cancel_lynch ?? 0;
      if (left <= 0) return null;
      return {
        roleId: player.roleId,
        title:
          player.roleId === 'pacifist'
            ? 'Người Yêu Hòa Bình - Hủy Treo Cổ'
            : 'Sói Hòa Bình - Hủy Treo Cổ',
        instruction: 'Kích hoạt 1 lần để hủy bỏ phiên bỏ phiếu treo cổ ngày hôm nay.',
        actionKind: 'activate_self',
        chargesLeft: left,
        validTargetIds: [],
        alreadyUsedToday: room.lynchCancelledToday,
      };
    }
    case 'blacksmith': {
      const left = player.roleCharges.silver ?? 0;
      if (left <= 0 || room.silverPowderTonight) return null;
      return {
        roleId: 'blacksmith',
        title: 'Thợ Rèn - Rải Bột Bạc',
        instruction: 'Kích hoạt để ngăn bầy Ma Sói cắn người vào đêm kế tiếp.',
        actionKind: 'activate_self',
        chargesLeft: left,
        validTargetIds: [],
        alreadyUsedToday: false,
      };
    }
    case 'shadow_wolf': {
      const left = player.roleCharges.shadow ?? 0;
      if (left <= 0 || room.phase !== 'DAY_VOTING' || room.shadowVoteActiveToday) return null;
      return {
        roleId: 'shadow_wolf',
        title: 'Sói Hắc Ám - Bóng Tối Thao Túng',
        instruction: 'Kích hoạt để nhân đôi sức mạnh phiếu bầu của các Ma Sói trong ngày hôm nay.',
        actionKind: 'activate_self',
        chargesLeft: left,
        validTargetIds: [],
        alreadyUsedToday: false,
      };
    }
    default:
      return null;
  }
}

export function buildNightPromptForPlayer(
  room: InternalRoomState,
  player: InternalPlayerState,
): NightActionPrompt | null {
  if (player.isSpectatorModerator || player.isSpectator || !player.isAlive || !player.roleId) {
    return null;
  }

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
        title: 'Thần Tình Yêu - Ghép Đôi',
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
        title: 'Bán Sói - Chọn Phe',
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
        title: 'Ăn Trộm - Hoán Đổi Vai Trò',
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

    // 1. Nhóm Ma Sói & Biến thể Sói
    if (player.effectiveFaction === 'WEREWOLF' || player.roleId === 'lone_wolf') {
      const nonWolfIds = alivePlayers
        .filter((p) => p.effectiveFaction !== 'WEREWOLF' && p.roleId !== 'lone_wolf')
        .map((p) => p.userId);
      const fellowWolfIds = alivePlayers
        .filter(
          (p) =>
            p.userId !== player.userId &&
            (p.effectiveFaction === 'WEREWOLF' || p.roleId === 'lone_wolf'),
        )
        .map((p) => p.userId);

      if (player.roleId === 'lone_wolf' && room.dayNumber >= 2 && room.dayNumber % 2 === 0) {
        const modes: NonNullable<NightActionPrompt['actionModes']> = [
          {
            id: 'wolf_bite',
            label: 'Vote cắn cùng bầy',
            minTargets: 1,
            maxTargets: 1,
            validTargetIds: nonWolfIds,
          },
        ];
        if (fellowWolfIds.length > 0) {
          modes.push({
            id: 'lone_wolf_hunt',
            label: 'Săn Sói đồng bọn (chỉ mình bạn thấy)',
            minTargets: 1,
            maxTargets: 1,
            validTargetIds: fellowWolfIds,
          });
        }
        return {
          roleId: 'lone_wolf',
          title: 'Sói Cô Độc - Cắn Chung & Săn Đồng Bọn',
          instruction:
            fellowWolfIds.length > 0
              ? 'Đêm chẵn: vừa vote cắn cùng bầy Sói, vừa có thể chọn riêng 1 con Sói đồng bọn để săn (chỉ mình bạn thấy).'
              : 'Vote cắn nạn nhân đêm nay.',
          actionType: 'select_one',
          validTargetIds: nonWolfIds,
          actionModes: modes,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }

      if (player.roleId === 'wolf_seer') {
        return {
          roleId: 'wolf_seer',
          title: 'Sói Tiên Tri - Soi Vai Trò',
          instruction: 'Chọn 1 người chơi ngoài bầy để soi vai trò thật (không tham gia vote cắn).',
          actionType: 'select_one',
          validTargetIds: nonWolfIds,
          actionModes: [
            { id: 'wolf_seer_inspect', label: 'Soi vai trò thật', minTargets: 1, maxTargets: 1 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }

      if (player.roleId === 'guardian_wolf') {
        if (fellowWolfIds.length === 0) return null;
        return {
          roleId: 'guardian_wolf',
          title: 'Sói Hộ Vệ - Bảo Vệ Đồng Bọn',
          instruction: 'Chọn 1 con Sói đồng bọn để bảo vệ khỏi đòn tấn công ban đêm (không tham gia vote cắn).',
          actionType: 'select_one',
          validTargetIds: fellowWolfIds,
          actionModes: [
            {
              id: 'guardian_wolf_protect',
              label: 'Bảo vệ Sói',
              minTargets: 1,
              maxTargets: 1,
              validTargetIds: fellowWolfIds,
            },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }

      const specialWolfModes: Array<{
        id: string;
        label: string;
        minTargets: number;
        maxTargets: number;
      }> = [{ id: 'wolf_bite', label: 'Vote cắn thường', minTargets: 1, maxTargets: 1 }];

      if (player.roleId === 'nightmare_wolf' && (player.roleCharges.nightmare ?? 0) > 0) {
        specialWolfModes.push({
          id: 'nightmare',
          label: `Ru ngủ chặn skill (còn ${player.roleCharges.nightmare})`,
          minTargets: 1,
          maxTargets: 1,
        });
      }
      if (player.roleId === 'curse_caster_wolf') {
        specialWolfModes.push({
          id: 'curse_block',
          label: 'Nguyền khóa năng lực',
          minTargets: 1,
          maxTargets: 1,
        });
      }
      if (player.roleId === 'wolf_shaman') {
        specialWolfModes.push({
          id: 'shaman_frame',
          label: 'Phủ bùa nhiễu Tiên Tri',
          minTargets: 1,
          maxTargets: 1,
        });
      }
      if (player.roleId === 'berserk_wolf' && (player.roleCharges.berserk ?? 0) > 0) {
        specialWolfModes.push({
          id: 'berserk_bite',
          label: 'Cuồng nộ xuyên bảo vệ (1 lần)',
          minTargets: 1,
          maxTargets: 1,
        });
      }
      if (player.roleId === 'kitten_wolf' && (player.roleCharges.infect ?? 0) > 0) {
        specialWolfModes.push({
          id: 'kitten_infect',
          label: 'Lây nhiễm thành Sói (1 lần)',
          minTargets: 1,
          maxTargets: 1,
        });
      }
      if (player.roleId === 'young_wolf') {
        specialWolfModes.push({
          id: 'mark_revenge',
          label: 'Đánh dấu kéo theo khi chết',
          minTargets: 1,
          maxTargets: 1,
        });
      }

      return {
        roleId: player.roleId,
        title: room.wolfDoubleKillTonight
          ? 'Bầy Ma Sói - Sói Con Báo Thù (Cắn tối đa 2)'
          : 'Bầy Ma Sói - Hành Động Ban Đêm',
        instruction:
          specialWolfModes.length > 1
            ? 'Chọn chế độ hành động và mục tiêu ban đêm.'
            : 'Thảo luận ở kênh Sói và chọn nạn nhân để cắn.',
        actionType: room.wolfDoubleKillTonight ? 'select_two' : 'wolf_vote',
        validTargetIds: nonWolfIds,
        ...(specialWolfModes.length > 1 && !room.wolfDoubleKillTonight
          ? { actionModes: specialWolfModes }
          : {}),
        alreadySubmitted: player.nightActionDone,
        selectedTargetIds: player.nightSelectedTargets,
      };
    }

    if (isVillagerDisabled) {
      return null;
    }

    // 2. Nhóm Dân Làng & Biến thể Dân Đợt 1 + Đợt 2
    switch (player.roleId) {
      case 'seer':
        return {
          roleId: 'seer',
          title: 'Tiên Tri - Soi Thân Phận',
          instruction: 'Chọn 1 người chơi để kiểm tra phe/vai trò của họ.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'fortune_teller':
        return {
          roleId: 'fortune_teller',
          title: 'Thầy Bói - Soi Hào Quang',
          instruction: 'Chọn 1 người chơi để xem hào quang Thiện / Ác / Không rõ.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'sheriff':
        return {
          roleId: 'sheriff',
          title: 'Cảnh Sát Trưởng - Theo Dõi',
          instruction: 'Chọn 1 người chơi để kiểm tra dấu vết tấn công khả nghi.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'detective':
        return {
          roleId: 'detective',
          title: 'Thám Tử - So Sánh 2 Người',
          instruction: 'Chọn 2 người chơi để biết họ cùng phe hay khác phe.',
          actionType: 'select_two',
          validTargetIds: allAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'bodyguard': {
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
          title: 'Bảo Vệ - Che Chở Đêm Nay',
          instruction: 'Chọn 1 người chơi để bảo vệ khỏi bị Sói cắn đêm nay.',
          actionType: 'select_one',
          validTargetIds: validIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'doctor':
        return {
          roleId: 'doctor',
          title: 'Bác Sĩ - Cứu Chữa',
          instruction: 'Chọn 1 người chơi để cứu chữa khỏi bị Sói cắn đêm nay.',
          actionType: 'select_one',
          validTargetIds: allAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'night_watchman': {
        const left = player.roleCharges.protect ?? 0;
        if (left <= 0) return null;
        return {
          roleId: 'night_watchman',
          title: `Người Gác Đêm - Bảo Vệ (còn ${left})`,
          instruction: 'Chọn 1 người chơi để canh gác bảo vệ đêm nay.',
          actionType: 'select_one',
          validTargetIds: allAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'butcher': {
        const left = player.roleCharges.protect ?? 0;
        if (left <= 0) return null;
        return {
          roleId: 'butcher',
          title: `Đồ Tể - Phát Thịt Cứu Người (còn ${left})`,
          instruction: 'Chọn 1 người chơi để đánh lạc hướng bầy Sói.',
          actionType: 'select_one',
          validTargetIds: allAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'beast_hunter':
        return {
          roleId: 'beast_hunter',
          title: 'Thợ Săn Quái Thú - Đặt Bẫy',
          instruction: 'Chọn 1 ngôi nhà để đặt bẫy; nếu Sói cắn nhà này, con Sói yếu nhất sẽ chết.',
          actionType: 'select_one',
          validTargetIds: allAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'hunter':
        return {
          roleId: 'hunter',
          title: 'Thợ Săn - Ngắm Bắn Mục Tiêu',
          instruction:
            'Chọn 1 người chơi để ngắm bắn; nếu bạn ngã xuống đêm nay hoặc bị treo cổ ngày mai, người đó sẽ chết theo.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'priest': {
        const left = player.roleCharges.holy_water ?? 0;
        if (left <= 0) return null;
        return {
          roleId: 'priest',
          title: 'Thầy Tu - Nước Thánh (1 lần)',
          instruction: 'Ném nước thánh: trúng Sói thì Sói chết, trúng Dân thì bạn hy sinh (hoặc bỏ qua).',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          actionModes: [
            { id: 'holy_water', label: 'Ném Nước Thánh', minTargets: 1, maxTargets: 1 },
            { id: 'skip', label: 'Giữ lại chưa dùng', minTargets: 0, maxTargets: 0 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'medium': {
        const deadVillagers = Array.from(room.players.values())
          .filter((p) => !p.isSpectatorModerator && !p.isAlive && p.effectiveFaction === 'VILLAGER')
          .map((p) => p.userId);
        const left = player.roleCharges.revive ?? 0;
        if (left <= 0 || deadVillagers.length === 0) return null;
        return {
          roleId: 'medium',
          title: 'Thầy Đồng - Hồi Sinh (1 lần)',
          instruction: 'Chọn 1 người Phe Dân đã chết để hồi sinh (hoặc bỏ qua).',
          actionType: 'select_one',
          validTargetIds: deadVillagers,
          actionModes: [
            { id: 'revive', label: 'Hồi sinh người này', minTargets: 1, maxTargets: 1 },
            { id: 'skip', label: 'Chưa hồi sinh', minTargets: 0, maxTargets: 0 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'jailer': {
        const execLeft = player.roleCharges.execute ?? 0;
        return {
          roleId: 'jailer',
          title: 'Quản Ngục - Tống Giam & Thẩm Vấn',
          instruction: 'Chọn 1 người để giam giữ ban đêm (và mở chat 1vs1 ẩn danh).',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          actionModes: [
            { id: 'jail', label: 'Chỉ giam giữ', minTargets: 1, maxTargets: 1 },
            ...(execLeft > 0
              ? [{ id: 'jail_execute', label: 'Giam & Xử tử (1 lần)', minTargets: 1, maxTargets: 1 }]
              : []),
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'spellcaster':
        return {
          roleId: 'spellcaster',
          title: 'Pháp Sư Câm - Khóa Mõm',
          instruction: 'Chọn 1 người chơi khiến họ không thể bật mic/chat/vote vào ngày mai.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'prostitute':
        return {
          roleId: 'prostitute',
          title: 'Kỹ Nữ - Ngủ Nhờ',
          instruction: 'Chọn 1 ngôi nhà để ngủ nhờ đêm nay (tránh bị Sói cắn nhà mình, nhưng cẩn thận nhà Sói!).',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'loudmouth':
      case 'avenger':
      case 'oracle':
        return {
          roleId: player.roleId,
          title:
            player.roleId === 'loudmouth'
              ? 'Cậu Bé Miệng Bự - Đánh Dấu Lật Bài'
              : player.roleId === 'avenger'
                ? 'Kẻ Báo Thù - Đánh Dấu Kéo Theo'
                : 'Người Khai Mệnh - Chọn Mục Tiêu',
          instruction: 'Chọn 1 người chơi để kích hoạt hiệu ứng khi bạn ngã xuống.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'santa':
        return {
          roleId: 'santa',
          title: 'Ông Già Noel - Tặng Quà',
          instruction: 'Chọn 1 người để kiểm tra Thiện/Ác và tặng quà bảo vệ nếu là người tốt.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'little_girl':
        if (room.dayNumber < 2) return null;
        return {
          roleId: 'little_girl',
          title: 'Cô Bé - Hé Mắt Nhìn Sói',
          instruction: 'Bạn có thể nghe lén kênh chat Sói đêm nay (cẩn thận bị phát hiện).',
          actionType: 'select_one',
          validTargetIds: [],
          actionModes: [
            { id: 'peek', label: 'Hé mắt theo dõi', minTargets: 0, maxTargets: 0 },
            { id: 'skip', label: 'Ngủ yên đêm nay', minTargets: 0, maxTargets: 0 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      // 3. Nhóm Solo Đợt 1 + Đợt 2
      case 'pied_piper': {
        const unhypnotizedIds = alivePlayers
          .filter((p) => p.userId !== player.userId && !p.isHypnotized)
          .map((p) => p.userId);
        return {
          roleId: 'pied_piper',
          title: 'Kẻ Thổi Sáo - Thôi Miên',
          instruction: 'Chọn tối đa 2 người chơi chưa bị thôi miên để ru ngủ đêm nay.',
          actionType: unhypnotizedIds.length >= 2 ? 'select_two' : 'select_one',
          validTargetIds: unhypnotizedIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'serial_killer':
        return {
          roleId: 'serial_killer',
          title: 'Sát Nhân Hàng Loạt - Đoạt Mạng',
          instruction: 'Chọn 1 người chơi để sát hại trong đêm nay.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'arsonist': {
        const undousedIds = alivePlayers
          .filter((p) => p.userId !== player.userId && !p.dousedByArsonist)
          .map((p) => p.userId);
        const hasDoused = alivePlayers.some((p) => p.dousedByArsonist);
        return {
          roleId: 'arsonist',
          title: 'Kẻ Phóng Hỏa - Xăng & Lửa',
          instruction: 'Tẩm xăng vào tối đa 2 nhà hoặc châm lửa thiêu rụi mọi nhà đã tẩm xăng.',
          actionType: 'select_two',
          validTargetIds: undousedIds,
          actionModes: [
            { id: 'douse', label: 'Tẩm xăng (1-2 nhà)', minTargets: 1, maxTargets: 2 },
            ...(hasDoused
              ? [{ id: 'ignite', label: '🔥 Châm lửa đốt toàn bộ', minTargets: 0, maxTargets: 0 }]
              : []),
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'bomber':
        return {
          roleId: 'bomber',
          title: 'Kẻ Đặt Bom - Cài Bom Hẹn Giờ',
          instruction: 'Chọn 1 người chơi để gài bom (bom sẽ phát nổ vào đêm tiếp theo).',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'cannibal': {
        const maxEat = 1 + player.cannibalHungerStacks;
        return {
          roleId: 'cannibal',
          title: `Kẻ Ăn Thịt Người (Tối đa ${maxEat} người)`,
          instruction: 'Chọn ăn thịt ngay hoặc nhịn đói để tích thêm mạng cho đêm sau.',
          actionType: maxEat > 1 ? 'select_two' : 'select_one',
          validTargetIds: otherAliveIds,
          actionModes: [
            { id: 'eat', label: `Ăn thịt (tối đa ${maxEat})`, minTargets: 1, maxTargets: maxEat },
            { id: 'starve', label: 'Nhịn đói tích lượt (+1)', minTargets: 0, maxTargets: 0 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'hacker':
        return {
          roleId: 'hacker',
          title: 'Tin Tặc - Xâm Nhập Hệ Thống',
          instruction: 'Chọn 1 người để gây nhiễu hôm nay và khiến họ gục ngã vào đêm sau.',
          actionType: 'select_one',
          validTargetIds: otherAliveIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      case 'zombie': {
        const nonZombies = alivePlayers
          .filter((p) => !p.isZombie && p.userId !== player.userId)
          .map((p) => p.userId);
        return {
          roleId: 'zombie',
          title: 'Xác Sống - Lây Nhiễm',
          instruction: 'Chọn 1 người chơi để cắn lây nhiễm thành Xác Sống.',
          actionType: 'select_one',
          validTargetIds: nonZombies,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'cult_leader': {
        const nonCult = alivePlayers
          .filter((p) => !p.isCultMember && p.userId !== player.userId)
          .map((p) => p.userId);
        return {
          roleId: 'cult_leader',
          title: 'Giáo Chủ - Chiêu Mộ Tín Đồ',
          instruction: 'Chọn 1 người để cải đạo vào giáo phái (cẩn thận nếu chọn trúng Ma Sói!).',
          actionType: 'select_one',
          validTargetIds: nonCult,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'bandit': {
        const nonBandit = alivePlayers
          .filter((p) => !p.isBanditAccomplice && p.userId !== player.userId)
          .map((p) => p.userId);
        return {
          roleId: 'bandit',
          title: 'Côn Đồ - Chiêu Mộ & Thanh Trừng',
          instruction: 'Chiêu mộ đồng phạm hoặc ra tay giết người.',
          actionType: 'select_one',
          validTargetIds: nonBandit,
          actionModes: [
            { id: 'recruit', label: 'Chiêu mộ đồng phạm', minTargets: 1, maxTargets: 1 },
            { id: 'bandit_kill', label: 'Giết mục tiêu', minTargets: 1, maxTargets: 1 },
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'illusionist': {
        const hasIllusioned = alivePlayers.some((p) => p.illusionedByIllusionist);
        return {
          roleId: 'illusionist',
          title: 'Sát Nhân Ảnh Thuật - Ảo Ảnh',
          instruction: 'Đặt ảo ảnh lên 1 người hoặc kích sát toàn bộ người đang dính ảo ảnh.',
          actionType: 'select_one',
          validTargetIds: alivePlayers
            .filter((p) => p.userId !== player.userId && !p.illusionedByIllusionist)
            .map((p) => p.userId),
          actionModes: [
            { id: 'disguise', label: 'Đặt ảo ảnh', minTargets: 1, maxTargets: 1 },
            ...(hasIllusioned
              ? [{ id: 'detonate_illusion', label: 'Kích sát người dính ảo ảnh', minTargets: 0, maxTargets: 0 }]
              : []),
          ],
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      case 'shapeshifter_wolf': {
        const deadIds = Array.from(room.players.values())
          .filter((p) => !p.isSpectatorModerator && !p.isSpectator && !p.isAlive)
          .map((p) => p.userId);
        if (deadIds.length === 0) return null;
        return {
          roleId: 'shapeshifter_wolf',
          title: 'Người Sói Hóa Hình - Sao Chép Xác',
          instruction: 'Chọn 1 người đã chết để giả dạng danh tính của họ.',
          actionType: 'select_one',
          validTargetIds: deadIds,
          alreadySubmitted: player.nightActionDone,
          selectedTargetIds: player.nightSelectedTargets,
        };
      }
      default:
        return null;
    }
  }

  // Pha Phù Thủy
  if (room.phase === 'NIGHT_WITCH') {
    if (player.roleId !== 'witch') return null;
    if (room.villagerSkillsDisabled) return null;
    if (!player.witchHealAvailable && !player.witchPoisonAvailable) return null;

    const canSeeVictim =
      player.witchHealAvailable || Boolean(room.settings.roleRules.witch_see_victim_when_empty);
    const computedVictims =
      room.pendingNightVictimIds !== null
        ? room.pendingNightVictimIds
        : room.pendingWolfVictimId
          ? [room.pendingWolfVictimId]
          : [];
    const allowSelfHeal = Boolean(room.settings.roleRules.witch_self_heal);
    const healableVictimIds = player.witchHealAvailable
      ? computedVictims.filter((id) => id !== player.userId || allowSelfHeal)
      : [];

    return {
      roleId: 'witch',
      title: 'Phù Thủy - Bình Cứu & Bình Độc',
      instruction:
        'Quyết định dùng Bình Cứu cho nạn nhân sắp chết hoặc Bình Độc tiêu diệt 1 người chơi.',
      actionType: 'witch_decision',
      validTargetIds: otherAliveIds,
      bittenVictimId: canSeeVictim ? (computedVictims[0] ?? null) : null,
      bittenVictimIds: canSeeVictim ? computedVictims : [],
      healableVictimIds,
      canUseHeal: healableVictimIds.length > 0,
      canUsePoison: player.witchPoisonAvailable,
      alreadySubmitted: player.nightActionDone,
      selectedTargetIds: player.nightSelectedTargets,
    };
  }

  // Pha Thợ Săn kéo theo khi chết
  if (room.phase === 'HUNTER_SHOT' && room.pendingHunterUserId === player.userId) {
    return {
      roleId: 'hunter',
      title: 'Thợ Săn - Phát Bắn Cuối Cùng',
      instruction: 'Bạn vừa ngã xuống! Chọn 1 người chơi còn sống để bắn kéo theo.',
      actionType: 'select_one',
      validTargetIds: otherAliveIds,
      alreadySubmitted: false,
      selectedTargetIds: [],
    };
  }

  return null;
}
