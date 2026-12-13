import {
  PHASE_ANIMATION_MS,
  ROLE_MAP,
  ROLE_REVEAL_BASE_MS,
  type GameOverSummary,
  type GamePhase,
} from '../../../shared/index';
import { getDatabaseRepository } from '../db/index';
import { roomManager } from '../rooms/roomManager';
import {
  computeWolfVictimId,
  getPlayerVoteWeight,
  getPlayingSeatCount,
} from '../rooms/roomSerializer';
import type { InternalRoomState } from '../rooms/types';
import { voiceController } from '../voice/voiceController';
import { resolveDeaths, type DeathEventInput } from './deathResolver';
import { buildNightPromptForPlayer } from './nightPrompts';
import { computePendingNightVictimIds, resolveNightMainEffects } from './nightResolver';
import { assignRoleToPlayer, dealRolesToPlayers } from './roleDealer';
import {
  checkWinCondition,
  isThirdPartyLoversCouple,
  type WinCheckResult,
} from './winChecker';

interface WitchPendingDecision {
  healVictim: boolean;
  healTargetId: string | null;
  poisonTargetId: string | null;
}

interface RoomEngineScratch {
  witchDecision: WitchPendingDecision | null;
  whiteWolfKillTargetId: string | null;
  pendingWolfExtraVictimId: string | null;
  pendingHunterQueue: string[];
  hunterReturnPhase: 'DAY_SPEAKING' | 'NIGHT_NEXT';
  activeTimeoutCallback: (() => void) | null;
  pendingResolveCallback: (() => void) | null;
  /** Thời gian cộng thêm cho hiệu ứng "trời tối" ở pha đêm đầu tiên của mỗi đêm */
  pendingNightIntroBonusMs: number;
  /** Việc cần làm sau pha MORNING_REVEAL (Thợ Săn / kiểm tra thắng / thảo luận) */
  afterMorningReveal: (() => void) | null;
}

export class GameEngine {
  private scratchByRoom = new Map<string, RoomEngineScratch>();

  private getScratch(roomId: string): RoomEngineScratch {
    let scratch = this.scratchByRoom.get(roomId);
    if (!scratch) {
      scratch = {
        witchDecision: null,
        whiteWolfKillTargetId: null,
        pendingWolfExtraVictimId: null,
        pendingHunterQueue: [],
        hunterReturnPhase: 'DAY_SPEAKING',
        activeTimeoutCallback: null,
        pendingResolveCallback: null,
        pendingNightIntroBonusMs: 0,
        afterMorningReveal: null,
      };
      this.scratchByRoom.set(roomId, scratch);
    }
    return scratch;
  }

  public clearRoomScratch(roomId: string): void {
    this.scratchByRoom.delete(roomId);
  }

  public handlePlayerRemovedMidMatch(room: InternalRoomState, removedUserId: string): void {
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return;

    if (room.phase === 'HUNTER_SHOT' && room.pendingHunterUserId === removedUserId) {
      this.resolveHunterShot(room, null);
      return;
    }

    if (room.phase === 'DAY_SPEAKING') {
      this.checkSkipSpeakingThreshold(room);
    }

    const win = checkWinCondition(room);
    if (win.hasWinner) {
      this.finishGame(room, win);
      return;
    }
  }

  public startGame(
    room: InternalRoomState,
    actorUserId: string,
  ): { ok: true } | { ok: false; error: string } {
    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Chủ phòng / Quản trò mới có thể bắt đầu trận.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Trận đấu đang diễn ra.' };
    }

    const seatCount = getPlayingSeatCount(room);
    if (seatCount !== room.settings.maxPlayers) {
      return {
        ok: false,
        error: `Cần đủ ${room.settings.maxPlayers} người chơi để bắt đầu.`,
      };
    }

    this.clearRoomScratch(room.roomId);
    dealRolesToPlayers(room);

    room.startedAt = new Date().toISOString();
    room.dayNumber = 0;
    room.actionLocked = false;
    room.recentDeathUserIds = [];
    room.gameOverSummary = null;
    room.villagerSkillsDisabled = false;
    room.wolfDoubleKillTonight = false;
    room.pendingWolfVictimId = null;
    room.pendingNightVictimIds = null;
    room.wolfVotes = {};
    room.pendingHunterUserId = null;
    room.skipSpeakingAgreedUserIds.clear();
    room.pendingSeatInviteUserIds.clear();
    room.pendingSeatRequestUserIds.clear();
    room.silverPowderTonight = false;
    room.lynchCancelledToday = false;
    room.lynchProtectedUserId = null;
    room.shadowVoteActiveToday = false;
    room.berserkActiveTonight = false;
    room.kittenInfectTonight = false;
    room.systemAnnouncements = ['🎴 Đã phát bài cho toàn bộ người chơi! Hãy kiểm tra vai trò của bạn.'];

    // Cộng thêm thời gian cho hiệu ứng phát bài + lật bài
    this.transitionToPhase(room, 'ROLE_REVEAL', ROLE_REVEAL_BASE_MS + PHASE_ANIMATION_MS.roleDeal, () => {
      this.startNextNight(room);
    });

    return { ok: true };
  }

  public advancePhaseManually(
    room: InternalRoomState,
    actorUserId: string,
    targetPhase?: GamePhase,
  ): { ok: true } | { ok: false; error: string } {
    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Quản trò mới có thể chuyển pha.' };
    }
    if (room.settings.hostMode !== 'MANUAL_MODERATOR') {
      return { ok: false, error: 'Phòng đang chạy chế độ Tự Động.' };
    }

    if (targetPhase === 'LOBBY') {
      return roomManager.resetRoomToLobby(room.roomId, actorUserId);
    }

    const advanceNightWithActionLock = (onResolve: () => void) => {
      if (!room.actionLocked && this.hasAnyEligibleNightActor(room)) {
        this.enterActionLockWindow(room, onResolve);
        return;
      }
      if (room.phaseTimer) {
        clearTimeout(room.phaseTimer);
        room.phaseTimer = null;
      }
      room.actionLocked = false;
      onResolve();
    };

    switch (room.phase) {
      case 'ROLE_REVEAL':
        this.startNextNight(room);
        break;
      case 'NIGHT_SETUP':
        advanceNightWithActionLock(() => this.enterNightMain(room));
        break;
      case 'NIGHT_MAIN':
        advanceNightWithActionLock(() => this.enterNightWitchOrMorning(room));
        break;
      case 'NIGHT_WITCH':
        advanceNightWithActionLock(() => this.resolveNightAndEnterMorning(room));
        break;
      case 'MORNING_REVEAL':
        this.leaveMorningReveal(room);
        break;
      case 'HUNTER_SHOT':
        this.resolveHunterShot(room, null);
        break;
      case 'DAY_SPEAKING':
        this.enterDayVoting(room);
        break;
      case 'DAY_VOTING':
        this.resolveDayVoting(room);
        break;
      case 'GAME_OVER':
        roomManager.resetRoomToLobby(room.roomId, actorUserId);
        break;
      default:
        return { ok: false, error: 'Không thể chuyển pha ở trạng thái hiện tại.' };
    }

    return { ok: true };
  }

  public submitNightAction(
    room: InternalRoomState,
    userId: string,
    payload: {
      targetUserIds: string[];
      actionMode?: string;
      witchAction?: 'heal' | 'poison' | 'both' | 'none';
      healVictim?: boolean;
      healTargetId?: string | null;
      poisonTargetId?: string | null;
      chosenFaction?: 'VILLAGER' | 'WEREWOLF';
    },
  ): { ok: true } | { ok: false; error: string } {
    const player = room.players.get(userId);
    if (!player || player.isSpectatorModerator || player.isSpectator) {
      return { ok: false, error: 'Bạn không thể thao tác lúc này.' };
    }

    if (room.phase === 'HUNTER_SHOT') {
      if (room.pendingHunterUserId !== userId) {
        return { ok: false, error: 'Không phải lượt bắn của bạn.' };
      }
      const targetId = payload.targetUserIds[0] ?? null;
      this.resolveHunterShot(room, targetId);
      return { ok: true };
    }

    if (!player.isAlive) {
      return { ok: false, error: 'Bạn đã chết nên không thể thao tác.' };
    }
    if (room.actionLocked) {
      return { ok: false, error: 'Đã hết giờ chọn, đang thực hiện hành động...' };
    }

    const prompt = buildNightPromptForPlayer(room, player);
    if (!prompt) {
      return { ok: false, error: 'Vai trò của bạn không có thao tác ở pha này.' };
    }

    const scratch = this.getScratch(room.roomId);

    // 1. Setup Đêm 1
    if (room.phase === 'NIGHT_SETUP') {
      if (player.roleId === 'cupid') {
        const unique = Array.from(new Set(payload.targetUserIds));
        if (unique.length > 2 || !unique.every((id) => prompt.validTargetIds.includes(id))) {
          return { ok: false, error: 'Mục tiêu ghép đôi không hợp lệ.' };
        }
        player.nightSelectedTargets = unique;
        player.nightActionDone = unique.length === 2;
      } else if (player.roleId === 'cursed_wolf') {
        if (payload.chosenFaction !== 'VILLAGER' && payload.chosenFaction !== 'WEREWOLF') {
          return { ok: false, error: 'Vui lòng chọn phe Dân Làng hoặc Ma Sói.' };
        }
        player.effectiveFaction = payload.chosenFaction;
        player.nightChatGroup = payload.chosenFaction === 'WEREWOLF' ? 'werewolf' : null;
        player.nightSelectedTargets = [];
        player.nightActionDone = true;
      } else if (player.roleId === 'robber') {
        if (payload.actionMode === 'skip') {
          player.nightActionMode = 'skip';
          player.nightSelectedTargets = [];
          player.nightActionDone = true;
        } else {
          const targetId = payload.targetUserIds[0];
          if (targetId && !prompt.validTargetIds.includes(targetId)) {
            return { ok: false, error: 'Mục tiêu tráo bài không hợp lệ.' };
          }
          player.nightActionMode = targetId ? 'rob' : null;
          player.nightSelectedTargets = targetId ? [targetId] : [];
          player.nightActionDone = Boolean(targetId);
        }
      }

      this.afterNightActionSubmitted(room, () => this.enterNightMain(room));
      return { ok: true };
    }

    // 2. Pha Đêm Chính
    if (room.phase === 'NIGHT_MAIN') {
      const mode = payload.actionMode ?? prompt.actionModes?.[0]?.id ?? null;

      const clearPreviousMainSelections = () => {
        if (player.effectiveFaction === 'WEREWOLF' || player.roleId === 'lone_wolf') {
          if (player.roleId === 'lone_wolf') {
            if (mode === 'lone_wolf_hunt') {
              player.loneWolfHuntTargetId = null;
              scratch.whiteWolfKillTargetId = null;
            } else {
              delete room.wolfVotes[player.userId];
              if (!payload.actionMode) {
                player.loneWolfHuntTargetId = null;
                scratch.whiteWolfKillTargetId = null;
              }
            }
          } else {
            delete room.wolfVotes[player.userId];
          }
        }
        if (player.roleId === 'hunter') {
          player.markedTargetUserId = null;
        }
        if (player.roleId === 'jailer' && player.jailTargetUserId) {
          const prevTarget = room.players.get(player.jailTargetUserId);
          if (prevTarget) prevTarget.jailedByUserId = null;
          player.jailTargetUserId = null;
        }
      };

      // Xử lý riêng các mode không cần mục tiêu (skip, ignite, starve, detonate_illusion, peek)
      if (
        mode === 'skip' ||
        mode === 'ignite' ||
        mode === 'starve' ||
        mode === 'detonate_illusion' ||
        mode === 'peek'
      ) {
        clearPreviousMainSelections();
        player.nightActionMode = mode;
        player.nightSelectedTargets = [];
        player.nightActionDone = true;
        this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
        return { ok: true };
      }

      // Cho phép bỏ chọn (targetUserIds rỗng) để đổi ý / đổi chế độ trước khi hết giờ
      if (payload.targetUserIds.length === 0) {
        clearPreviousMainSelections();
        player.nightActionMode = mode;
        if (player.roleId === 'lone_wolf' && mode === 'lone_wolf_hunt') {
          player.nightActionDone = player.nightSelectedTargets.length > 0;
        } else {
          player.nightSelectedTargets = [];
          player.nightActionDone = false;
        }
        this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
        return { ok: true };
      }

      // Nhóm Ma Sói & Biến thể Sói
      if (player.effectiveFaction === 'WEREWOLF' || player.roleId === 'lone_wolf') {
        if (player.roleId === 'lone_wolf' && prompt.loneWolfHuntPoolIds?.length && mode !== 'lone_wolf_hunt') {
          const bitePool = prompt.loneWolfBitePoolIds ?? [];
          const huntPool = prompt.loneWolfHuntPoolIds;
          const validIds = Array.from(new Set(payload.targetUserIds)).filter((id) =>
            prompt.validTargetIds.includes(id),
          );
          if (validIds.length === 0) {
            return { ok: false, error: 'Vui lòng chọn mục tiêu hợp lệ.' };
          }
          const biteChosen = validIds.filter((id) => bitePool.includes(id));
          const huntChosen = validIds.filter((id) => huntPool.includes(id));

          if (biteChosen.length > 0) {
            const pickedBite = biteChosen[biteChosen.length - 1]!;
            player.nightSelectedTargets = [pickedBite];
            room.wolfVotes[player.userId] = pickedBite;
          } else {
            player.nightSelectedTargets = [];
            delete room.wolfVotes[player.userId];
          }

          if (huntChosen.length > 0) {
            const pickedHunt = huntChosen[huntChosen.length - 1]!;
            player.loneWolfHuntTargetId = pickedHunt;
            scratch.whiteWolfKillTargetId = pickedHunt;
          } else {
            player.loneWolfHuntTargetId = null;
            scratch.whiteWolfKillTargetId = null;
          }

          player.nightActionMode = null;
          player.nightActionDone = Boolean(
            player.nightSelectedTargets.length > 0 || player.loneWolfHuntTargetId,
          );
          this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
          return { ok: true };
        }

        if (player.roleId === 'lone_wolf' && mode === 'lone_wolf_hunt') {
          if (room.dayNumber < 2 || room.dayNumber % 2 !== 0) {
            return { ok: false, error: 'Chỉ có thể săn Sói đồng bọn vào đêm chẵn.' };
          }
          const huntPool =
            prompt.loneWolfHuntPoolIds ??
            prompt.actionModes?.find((m) => m.id === 'lone_wolf_hunt')?.validTargetIds ??
            [];
          const pickedId = payload.targetUserIds.find((id) => huntPool.includes(id));
          if (!pickedId) {
            return { ok: false, error: 'Vui lòng chọn 1 con Sói đồng bọn hợp lệ để săn.' };
          }
          player.loneWolfHuntTargetId = pickedId;
          scratch.whiteWolfKillTargetId = pickedId;
          player.nightActionMode = mode;
          player.nightActionDone = true;
          this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
          return { ok: true };
        }

        const modePool =
          prompt.actionModes?.find((m) => m.id === mode)?.validTargetIds ?? prompt.validTargetIds;
        const cleanTargets = Array.from(new Set(payload.targetUserIds)).filter((id) =>
          modePool.includes(id),
        );

        clearPreviousMainSelections();

        if (cleanTargets.length === 0) {
          return { ok: false, error: 'Vui lòng chọn mục tiêu hợp lệ.' };
        }

        player.nightActionMode = mode;
        player.nightSelectedTargets = cleanTargets.slice(0, room.wolfDoubleKillTonight ? 2 : 1);
        player.nightActionDone = true;

        // Chỉ các Sói có chức năng cắn mới tham gia vote cắn (không tính wolf_seer / guardian_wolf)
        const canBitePack = player.roleId !== 'wolf_seer' && player.roleId !== 'guardian_wolf';
        if (
          canBitePack &&
          (!mode ||
            mode === 'wolf_bite' ||
            mode === 'berserk_bite' ||
            mode === 'kitten_infect')
        ) {
          room.wolfVotes[player.userId] = cleanTargets[0]!;
          if (room.wolfDoubleKillTonight && cleanTargets[1]) {
            scratch.pendingWolfExtraVictimId = cleanTargets[1];
          }
        }

        this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
        return { ok: true };
      }

      // Các role chọn nhiều mục tiêu (Thám Tử = 2, Kẻ Thổi Sáo = 1-2, Phóng Hỏa = 1-2, Ăn Thịt = 1..max)
      if (
        player.roleId === 'pied_piper' ||
        player.roleId === 'detective' ||
        player.roleId === 'arsonist' ||
        player.roleId === 'cannibal'
      ) {
        const unique = Array.from(new Set(payload.targetUserIds)).filter((id) =>
          prompt.validTargetIds.includes(id),
        );
        if (unique.length === 0) {
          return { ok: false, error: 'Mục tiêu không hợp lệ.' };
        }
        player.nightActionMode = mode;
        player.nightSelectedTargets = unique;
        player.nightActionDone =
          player.roleId === 'detective' ? unique.length === 2 : unique.length > 0;
        this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
        return { ok: true };
      }

      // Các role chọn 1 mục tiêu
      const targetId = payload.targetUserIds[0];
      if (!targetId || !prompt.validTargetIds.includes(targetId)) {
        return { ok: false, error: 'Mục tiêu không hợp lệ.' };
      }

      player.nightActionMode = mode;
      player.nightSelectedTargets = [targetId];
      player.nightActionDone = true;

      if (player.roleId === 'jailer') {
        if (player.jailTargetUserId) {
          const prevTarget = room.players.get(player.jailTargetUserId);
          if (prevTarget) prevTarget.jailedByUserId = null;
        }
        player.jailTargetUserId = targetId;
        const targetPlayer = room.players.get(targetId);
        if (targetPlayer) {
          targetPlayer.jailedByUserId = player.userId;
        }
      }

      this.afterNightActionSubmitted(room, () => this.enterNightWitchOrMorning(room));
      return { ok: true };
    }

    // 3. Pha Phù Thủy
    if (room.phase === 'NIGHT_WITCH' && player.roleId === 'witch') {
      const wantHeal = Boolean(
        payload.healVictim ||
          payload.healTargetId ||
          payload.witchAction === 'heal' ||
          payload.witchAction === 'both',
      );
      const healableIds =
        prompt.healableVictimIds ?? (prompt.bittenVictimId ? [prompt.bittenVictimId] : []);
      const resolvedHealTargetId = wantHeal
        ? (payload.healTargetId ?? healableIds[0] ?? null)
        : null;
      const poisonTargetId =
        payload.poisonTargetId && prompt.validTargetIds.includes(payload.poisonTargetId)
          ? payload.poisonTargetId
          : null;
      const wantPoison = Boolean(poisonTargetId);

      if (wantHeal && (!prompt.canUseHeal || !resolvedHealTargetId || !healableIds.includes(resolvedHealTargetId))) {
        return { ok: false, error: 'Bạn không thể dùng Bình Cứu cho mục tiêu này đêm nay.' };
      }
      if (wantPoison && !prompt.canUsePoison) {
        return { ok: false, error: 'Bạn đã hết Bình Độc.' };
      }
      if (wantHeal && wantPoison && !room.settings.roleRules.witch_both_potions_one_night) {
        return { ok: false, error: 'Luật phòng không cho phép dùng cả 2 bình trong cùng 1 đêm.' };
      }

      scratch.witchDecision = {
        healVictim: Boolean(resolvedHealTargetId),
        healTargetId: resolvedHealTargetId,
        poisonTargetId,
      };
      player.nightWitchHeal = Boolean(resolvedHealTargetId);
      player.nightWitchHealTargetId = resolvedHealTargetId;
      player.nightSelectedTargets = poisonTargetId ? [poisonTargetId] : [];
      player.nightActionDone = Boolean(resolvedHealTargetId) || wantPoison || payload.witchAction === 'none';

      this.afterNightActionSubmitted(room, () => this.resolveNightAndEnterMorning(room));
      return { ok: true };
    }

    return { ok: false, error: 'Thao tác không hợp lệ trong pha hiện tại.' };
  }

  public submitDayAction(
    room: InternalRoomState,
    userId: string,
    targetUserId?: string,
  ): { ok: true } | { ok: false; error: string } {
    const player = room.players.get(userId);
    if (!player || !player.isAlive || player.isSpectatorModerator) {
      return { ok: false, error: 'Bạn không thể dùng kỹ năng ban ngày.' };
    }
    const prompt = buildNightPromptForPlayer(room, player);
    void prompt;

    if (room.phase !== 'DAY_SPEAKING' && room.phase !== 'DAY_VOTING') {
      return { ok: false, error: 'Chỉ dùng được kỹ năng này vào Ban Ngày.' };
    }
    if (room.villagerSkillsDisabled && player.effectiveFaction === 'VILLAGER') {
      return { ok: false, error: 'Kỹ năng Phe Dân đã bị vô hiệu hóa do treo cổ nhầm Già Làng.' };
    }

    switch (player.roleId) {
      case 'gunner': {
        const bullets = player.roleCharges.bullet ?? 0;
        if (room.phase !== 'DAY_SPEAKING' || bullets <= 0 || player.dayActionUsedToday) {
          return { ok: false, error: 'Bạn không thể bắn ngay lúc này.' };
        }
        const target = targetUserId ? room.players.get(targetUserId) : undefined;
        if (!target || !target.isAlive || target.isSpectatorModerator || target.userId === userId) {
          return { ok: false, error: 'Mục tiêu bắn không hợp lệ.' };
        }
        player.roleCharges.bullet = bullets - 1;
        player.dayActionUsedToday = true;
        player.isRevealedPublicly = true;

        room.systemAnnouncements.push(`🎯 ${player.displayName} đã lật bài Xạ Thủ và nổ súng vào ${target.displayName}!`);
        const res = resolveDeaths(room, [{ userId: target.userId, cause: 'gunner_shot' }]);
        room.systemAnnouncements.push(...res.announcements);

        const win = checkWinCondition(room);
        if (win.hasWinner) {
          this.finishGame(room, win);
          return { ok: true };
        }
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      case 'mayor': {
        if (player.isRevealedPublicly) {
          return { ok: false, error: 'Bạn đã công khai Thị Trưởng rồi.' };
        }
        player.isRevealedPublicly = true;
        room.systemAnnouncements.push(`🏛️ ${player.displayName} công khai thân phận Thị Trưởng (phiếu bầu x2)!`);
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      case 'flower_child': {
        const left = player.roleCharges.save_lynch ?? 0;
        if (left <= 0 || player.dayActionUsedToday) {
          return { ok: false, error: 'Bạn đã dùng kỹ năng Hoa Bé Con rồi.' };
        }
        const target = targetUserId ? room.players.get(targetUserId) : undefined;
        if (!target || !target.isAlive || target.isSpectatorModerator) {
          return { ok: false, error: 'Mục tiêu bảo vệ không hợp lệ.' };
        }
        player.roleCharges.save_lynch = left - 1;
        player.dayActionUsedToday = true;
        room.lynchProtectedUserId = target.userId;
        player.privateNotices.push(`🌸 Bạn đã bảo vệ ${target.displayName} khỏi bị treo cổ hôm nay.`);
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      case 'pacifist':
      case 'pacifist_wolf': {
        const left = player.roleCharges.cancel_lynch ?? 0;
        if (left <= 0 || room.lynchCancelledToday) {
          return { ok: false, error: 'Không thể hủy bỏ phiếu hôm nay.' };
        }
        player.roleCharges.cancel_lynch = left - 1;
        room.lynchCancelledToday = true;
        room.systemAnnouncements.push(
          `🕊️ Lệnh Hòa Bình đã được kích hoạt - hôm nay cả làng sẽ không treo cổ ai!`,
        );
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      case 'blacksmith': {
        const left = player.roleCharges.silver ?? 0;
        if (left <= 0 || room.silverPowderTonight) {
          return { ok: false, error: 'Bạn đã rải bột bạc rồi.' };
        }
        player.roleCharges.silver = left - 1;
        room.silverPowderTonight = true;
        room.systemAnnouncements.push(
          `⚒️ Thợ Rèn ${player.displayName} đã rải bột bạc! Bầy Sói không thể cắn ai vào đêm tới.`,
        );
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      case 'shadow_wolf': {
        const left = player.roleCharges.shadow ?? 0;
        if (left <= 0 || room.phase !== 'DAY_VOTING' || room.shadowVoteActiveToday) {
          return { ok: false, error: 'Chỉ kích hoạt Sói Hắc Ám trong pha bỏ phiếu.' };
        }
        player.roleCharges.shadow = left - 1;
        room.shadowVoteActiveToday = true;
        player.privateNotices.push('🌑 Bóng tối đã kích hoạt: phiếu bầu của phe Sói được tăng cường hôm nay!');
        roomManager.broadcastRoomState(room);
        return { ok: true };
      }

      default:
        return { ok: false, error: 'Vai trò của bạn không có kỹ năng ban ngày.' };
    }
  }

  public submitDayVote(
    room: InternalRoomState,
    userId: string,
    targetUserId: string | null,
  ): { ok: true } | { ok: false; error: string } {
    if (room.phase !== 'DAY_VOTING') {
      return { ok: false, error: 'Hiện chưa phải pha bỏ phiếu.' };
    }
    if (room.actionLocked) {
      return { ok: false, error: 'Đã hết giờ bỏ phiếu, đang chốt kết quả...' };
    }

    const voter = room.players.get(userId);
    if (!voter || !voter.isAlive || voter.isSpectatorModerator) {
      return { ok: false, error: 'Chỉ người chơi còn sống mới được bỏ phiếu.' };
    }
    if (voter.isSilencedToday) {
      return { ok: false, error: 'Bạn đang bị khóa mõm hôm nay nên không thể bỏ phiếu.' };
    }

    if (targetUserId !== null) {
      const target = room.players.get(targetUserId);
      if (!target || !target.isAlive || target.isSpectatorModerator) {
        return { ok: false, error: 'Mục tiêu bỏ phiếu không hợp lệ.' };
      }
    }

    voter.votedForUserId = targetUserId;
    roomManager.broadcastRoomState(room);
    return { ok: true };
  }

  private startNextNight(room: InternalRoomState): void {
    room.dayNumber += 1;
    const scratch = this.getScratch(room.roomId);
    scratch.pendingNightIntroBonusMs = PHASE_ANIMATION_MS.nightIntro;
    room.recentDeathUserIds = [];
    scratch.witchDecision = null;
    scratch.whiteWolfKillTargetId = null;
    scratch.pendingWolfExtraVictimId = null;
    room.pendingWolfVictimId = null;
    room.pendingNightVictimIds = null;
    room.wolfVotes = {};
    room.berserkActiveTonight = false;
    room.kittenInfectTonight = false;
    room.lynchCancelledToday = false;
    room.lynchProtectedUserId = null;
    room.shadowVoteActiveToday = false;

    for (const p of room.players.values()) {
      p.votedForUserId = null;
      p.isSilencedToday = false;
      p.jailTargetUserId = null;
      p.jailedByUserId = null;
      p.isNightBlocked = false;
      p.shamanFramedTonight = false;
      p.visitingTargetUserId = null;
      p.dayActionUsedToday = false;
      p.nightActionDone = false;
      p.nightSelectedTargets = [];
      p.nightActionMode = null;
      p.loneWolfHuntTargetId = null;
      p.nightWitchHeal = false;
      p.nightWitchHealTargetId = null;
      if (p.roleId === 'hunter') {
        p.markedTargetUserId = null;
      }
    }

    const hasSetupRole =
      room.dayNumber === 1 &&
      Array.from(room.players.values()).some(
        (p) =>
          p.isAlive &&
          (p.roleId === 'cupid' ||
            p.roleId === 'robber' ||
            (p.roleId === 'cursed_wolf' &&
              room.settings.roleRules.cursed_wolf_mode === 'choose_night_1')),
      );

    if (hasSetupRole) {
      this.enterNightSetup(room);
    } else {
      this.enterNightMain(room);
    }
  }

  private enterNightSetup(room: InternalRoomState): void {
    room.systemAnnouncements.push(`🌙 Đêm ${room.dayNumber} - Chuẩn bị có nhiều diễn biến bất ngờ.`);
    this.scheduleNightStageWithEmptyRandomDelay(
      room,
      'NIGHT_SETUP',
      room.settings.nightStageDurationSec,
      () => {
        this.resolveNightSetup(room);
        this.enterNightMain(room);
      },
    );
  }

  private resolveNightSetup(room: InternalRoomState): void {
    for (const player of room.players.values()) {
      if (!player.isAlive || player.isSpectatorModerator) continue;

      if (player.roleId === 'cupid' && player.nightSelectedTargets.length === 2) {
        const [idA, idB] = player.nightSelectedTargets;
        const pA = idA ? room.players.get(idA) : undefined;
        const pB = idB ? room.players.get(idB) : undefined;
        if (pA && pB) {
          pA.loverPartnerUserId = pB.userId;
          pB.loverPartnerUserId = pA.userId;
        }
        player.nightSelectedTargets = [];
      }

      if (player.roleId === 'robber' && player.nightSelectedTargets.length === 1) {
        const targetId = player.nightSelectedTargets[0];
        const target = targetId ? room.players.get(targetId) : undefined;
        if (target && target.roleId) {
          const targetRole = target.roleId;
          assignRoleToPlayer(target, 'villager');
          assignRoleToPlayer(player, targetRole);
        }
        player.nightSelectedTargets = [];
      }
    }

    // Gửi thông báo mật cho Cặp Đôi sau khi tất cả vai trò setup (kể cả Tráo bài / Bán Sói) đã hoàn tất
    const notifiedLovers = new Set<string>();
    for (const p of room.players.values()) {
      if (!p.loverPartnerUserId || notifiedLovers.has(p.userId)) continue;
      const partner = room.players.get(p.loverPartnerUserId);
      if (!partner) continue;
      notifiedLovers.add(p.userId);
      notifiedLovers.add(partner.userId);
      if (isThirdPartyLoversCouple(room, p, partner)) {
        p.privateNotices.push(
          `💘 Bạn đã ghép đôi với ${partner.displayName} thành Phe Cặp Đôi Độc Lập! Hai bạn thắng khi là 2 người cuối cùng còn sống.`,
        );
        partner.privateNotices.push(
          `💘 Bạn đã ghép đôi với ${p.displayName} thành Phe Cặp Đôi Độc Lập! Hai bạn thắng khi là 2 người cuối cùng còn sống.`,
        );
      } else {
        p.privateNotices.push(
          `💘 Bạn đã ghép đôi với ${partner.displayName}. Nếu một người ngã xuống, người còn lại sẽ chết theo.`,
        );
        partner.privateNotices.push(
          `💘 Bạn đã ghép đôi với ${p.displayName}. Nếu một người ngã xuống, người còn lại sẽ chết theo.`,
        );
      }
    }
  }

  private enterNightMain(room: InternalRoomState): void {
    if (room.dayNumber === 1) {
      this.resolveNightSetup(room);
    }
    for (const p of room.players.values()) {
      p.nightActionDone = false;
      p.nightSelectedTargets = [];
      p.nightActionMode = null;
      p.loneWolfHuntTargetId = null;
      p.nightWitchHeal = false;
      p.nightWitchHealTargetId = null;
    }

    room.systemAnnouncements.push(`🌙 Đêm ${room.dayNumber} buông xuống. Cả làng chìm vào giấc ngủ...`);
    this.scheduleNightStageWithEmptyRandomDelay(
      room,
      'NIGHT_MAIN',
      room.settings.nightStageDurationSec,
      () => this.enterNightWitchOrMorning(room),
    );
  }

  private enterNightWitchOrMorning(room: InternalRoomState): void {
    const scratch = this.getScratch(room.roomId);
    room.pendingWolfVictimId = this.computeWolfVictim(room);
    room.pendingNightVictimIds = computePendingNightVictimIds(room, {
      extraWolfVictimId: scratch.pendingWolfExtraVictimId,
      whiteWolfKillTargetId: scratch.whiteWolfKillTargetId,
    });

    for (const p of room.players.values()) {
      if (p.roleId === 'witch') {
        p.nightActionDone = false;
        p.nightSelectedTargets = [];
        p.nightWitchHeal = false;
        p.nightWitchHealTargetId = null;
      }
    }

    const roomHasWitch =
      (room.settings.roleCounts.witch ?? 0) > 0 ||
      (room.settings.roleCounts.rsv ?? 0) > 0 ||
      Array.from(room.players.values()).some((p) => p.originalRoleId === 'witch');

    if (!roomHasWitch) {
      this.resolveNightAndEnterMorning(room);
      return;
    }

    this.scheduleNightStageWithEmptyRandomDelay(
      room,
      'NIGHT_WITCH',
      room.settings.witchStageDurationSec,
      () => this.resolveNightAndEnterMorning(room),
    );
  }

  private resolveNightAndEnterMorning(room: InternalRoomState): void {
    const scratch = this.getScratch(room.roomId);
    const nightEffects = resolveNightMainEffects(room);

    const witch = Array.from(room.players.values()).find(
      (p) => p.isAlive && p.roleId === 'witch' && !p.isNightBlocked && !room.villagerSkillsDisabled,
    );
    const witchHealedUserIds = new Set<string>();
    const deathInputs: DeathEventInput[] = [...nightEffects.extraDeaths];

    if (witch && scratch.witchDecision) {
      const healTarget = scratch.witchDecision.healTargetId ?? room.pendingWolfVictimId;
      if (scratch.witchDecision.healVictim && witch.witchHealAvailable && healTarget) {
        witch.witchHealAvailable = false;
        witchHealedUserIds.add(healTarget);
      }
      if (scratch.witchDecision.poisonTargetId && witch.witchPoisonAvailable) {
        witch.witchPoisonAvailable = false;
        deathInputs.push({
          userId: scratch.witchDecision.poisonTargetId,
          cause: 'witch_poison',
        });
      }
    }

    if (room.pendingWolfVictimId) {
      deathInputs.push({ userId: room.pendingWolfVictimId, cause: 'wolf_bite' });
    }
    if (room.wolfDoubleKillTonight && scratch.pendingWolfExtraVictimId) {
      deathInputs.push({ userId: scratch.pendingWolfExtraVictimId, cause: 'wolf_bite' });
    }
    if (scratch.whiteWolfKillTargetId) {
      deathInputs.push({ userId: scratch.whiteWolfKillTargetId, cause: 'lone_wolf' });
    }

    room.wolfDoubleKillTonight = false;

    const deathResult = resolveDeaths(room, deathInputs, {
      protectedUserIds: nightEffects.protectedUserIds,
      jailedUserIds: nightEffects.jailedUserIds,
      guardianWolfProtectedIds: nightEffects.guardianWolfProtectedIds,
      witchHealedUserIds,
      silverPowderTonight: room.silverPowderTonight,
      berserkPierce: room.berserkActiveTonight,
      kittenInfect: nightEffects.infectedWolfVictim,
    });

    room.silverPowderTonight = false;
    room.berserkActiveTonight = false;
    room.kittenInfectTonight = false;

    if (nightEffects.extraAnnouncements.length > 0) {
      room.systemAnnouncements.push(...nightEffects.extraAnnouncements);
    }

    if (deathResult.deadUserIds.length === 0) {
      room.systemAnnouncements.push(
        `☀️ Ngày ${room.dayNumber} - Đêm qua là một đêm bình yên, không ai thiệt mạng!`,
      );
    } else {
      room.systemAnnouncements.push(`☀️ Ngày ${room.dayNumber}!`);
      room.systemAnnouncements.push(...deathResult.announcements);
    }

    // Pha MORNING_REVEAL: client chạy hiệu ứng trời sáng + thông báo người chết.
    // Sau đó mới xử lý Thợ Săn / kiểm tra thắng / vào thảo luận như cũ.
    room.recentDeathUserIds = [...deathResult.deadUserIds];
    const pendingHunters = [...deathResult.pendingHunterUserIds];
    scratch.afterMorningReveal = () => {
      if (pendingHunters.length > 0) {
        scratch.pendingHunterQueue = pendingHunters;
        scratch.hunterReturnPhase = 'DAY_SPEAKING';
        this.enterNextHunterShot(room);
        return;
      }

      const win = checkWinCondition(room);
      if (win.hasWinner) {
        this.finishGame(room, win);
        return;
      }

      this.enterDaySpeaking(room);
    };

    this.transitionToPhase(room, 'MORNING_REVEAL', PHASE_ANIMATION_MS.morningReveal, () =>
      this.leaveMorningReveal(room),
    );
  }

  private leaveMorningReveal(room: InternalRoomState): void {
    const scratch = this.getScratch(room.roomId);
    const next = scratch.afterMorningReveal;
    scratch.afterMorningReveal = null;
    if (next) next();
    else this.enterDaySpeaking(room);
  }

  private enterNextHunterShot(room: InternalRoomState): void {
    const scratch = this.getScratch(room.roomId);
    const hunterId = scratch.pendingHunterQueue.shift();
    if (!hunterId) {
      const win = checkWinCondition(room);
      if (win.hasWinner) {
        this.finishGame(room, win);
        return;
      }
      if (scratch.hunterReturnPhase === 'DAY_SPEAKING') {
        this.enterDaySpeaking(room);
      } else {
        this.startNextNight(room);
      }
      return;
    }

    room.pendingHunterUserId = hunterId;
    const hunter = room.players.get(hunterId);
    room.systemAnnouncements.push(
      `🔫 ${hunter?.displayName ?? 'Thợ Săn'} vừa ngã xuống và đang nhắm phát súng cuối cùng...`,
    );

    this.transitionToPhase(room, 'HUNTER_SHOT', 25_000, () => {
      this.resolveHunterShot(room, null);
    });
  }

  private resolveHunterShot(room: InternalRoomState, targetUserId: string | null): void {
    const scratch = this.getScratch(room.roomId);
    room.pendingHunterUserId = null;

    if (targetUserId) {
      const target = room.players.get(targetUserId);
      if (target && target.isAlive && !target.isSpectatorModerator) {
        const res = resolveDeaths(room, [{ userId: targetUserId, cause: 'hunter_shot' }]);
        room.systemAnnouncements.push(...res.announcements);
        if (res.pendingHunterUserIds.length > 0) {
          scratch.pendingHunterQueue.push(...res.pendingHunterUserIds);
        }
      }
    } else {
      room.systemAnnouncements.push('🔫 Thợ Săn quyết định không nổ súng.');
    }

    this.enterNextHunterShot(room);
  }

  private enterDaySpeaking(room: InternalRoomState): void {
    room.skipSpeakingAgreedUserIds.clear();
    for (const p of room.players.values()) {
      p.votedForUserId = null;
      p.jailTargetUserId = null;
      p.jailedByUserId = null;
    }

    const micHint = room.settings.micUnlimited
      ? 'Không giới hạn giờ mic'
      : `tối đa ${room.settings.micDurationSec}s/lượt`;
    room.systemAnnouncements.push(
      `🗣️ Ngày ${room.dayNumber} - Thảo luận! Bấm Mic để phát biểu (${micHint}).`,
    );

    this.transitionToPhase(
      room,
      'DAY_SPEAKING',
      room.settings.daySpeakingDurationSec * 1000 + PHASE_ANIMATION_MS.dayAnnounce,
      () => this.enterDayVoting(room),
    );
  }

  public toggleAgreeSkipSpeaking(
    room: InternalRoomState,
    userId: string,
  ): { ok: true } | { ok: false; error: string } {
    if (room.phase !== 'DAY_SPEAKING') {
      return { ok: false, error: 'Chỉ dùng được trong pha Thảo luận ban ngày.' };
    }
    const player = room.players.get(userId);
    if (!player || !player.isAlive || player.isSpectatorModerator || !player.isConnected) {
      return { ok: false, error: 'Chỉ người chơi còn sống đang online mới được đồng ý bỏ phiếu.' };
    }

    if (room.skipSpeakingAgreedUserIds.has(userId)) {
      room.skipSpeakingAgreedUserIds.delete(userId);
    } else {
      room.skipSpeakingAgreedUserIds.add(userId);
    }

    this.checkSkipSpeakingThreshold(room);
    return { ok: true };
  }

  public checkSkipSpeakingThreshold(room: InternalRoomState): void {
    if (room.phase !== 'DAY_SPEAKING') return;
    const activeAlive = Array.from(room.players.values()).filter(
      (p) => !p.isSpectatorModerator && p.isAlive && p.isConnected,
    );
    if (
      activeAlive.length > 0 &&
      activeAlive.every((p) => room.skipSpeakingAgreedUserIds.has(p.userId))
    ) {
      if (room.phaseTimer) {
        clearTimeout(room.phaseTimer);
        room.phaseTimer = null;
      }
      room.skipSpeakingAgreedUserIds.clear();
      room.systemAnnouncements.push(
        '⏩ Toàn bộ người chơi đã đồng ý chuyển ngay sang Bỏ phiếu!',
      );
      this.enterDayVoting(room);
      return;
    }
    roomManager.broadcastRoomState(room);
  }

  public applyLiveTimerPatch(
    room: InternalRoomState,
    patch: {
      daySpeakingDurationSec?: number;
      dayVotingDurationSec?: number;
      nightStageDurationSec?: number;
      witchStageDurationSec?: number;
      postGameDurationSec?: number;
    },
  ): void {
    if (room.settings.hostMode === 'MANUAL_MODERATOR' || !room.phaseEndsAt || room.actionLocked) {
      return;
    }
    const scratch = this.getScratch(room.roomId);
    if (!scratch.activeTimeoutCallback) return;

    let newDurationSec: number | null = null;
    if (room.phase === 'DAY_SPEAKING' && patch.daySpeakingDurationSec !== undefined) {
      newDurationSec = room.settings.daySpeakingDurationSec;
    } else if (room.phase === 'DAY_VOTING' && patch.dayVotingDurationSec !== undefined) {
      newDurationSec = room.settings.dayVotingDurationSec;
    } else if (
      (room.phase === 'NIGHT_SETUP' || room.phase === 'NIGHT_MAIN') &&
      patch.nightStageDurationSec !== undefined
    ) {
      newDurationSec = room.settings.nightStageDurationSec;
    } else if (room.phase === 'NIGHT_WITCH' && patch.witchStageDurationSec !== undefined) {
      newDurationSec = room.settings.witchStageDurationSec;
    } else if (room.phase === 'GAME_OVER' && patch.postGameDurationSec !== undefined) {
      newDurationSec = room.settings.postGameDurationSec;
    }

    if (newDurationSec === null) return;
    if (
      (room.phase === 'NIGHT_SETUP' ||
        room.phase === 'NIGHT_MAIN' ||
        room.phase === 'NIGHT_WITCH') &&
      scratch.pendingResolveCallback
    ) {
      this.transitionToPhaseWithLock(
        room,
        room.phase,
        newDurationSec * 1000,
        scratch.pendingResolveCallback,
      );
      return;
    }
    const cb = scratch.activeTimeoutCallback;
    this.transitionToPhase(room, room.phase, newDurationSec * 1000, cb);
  }

  private enterDayVoting(room: InternalRoomState): void {
    room.systemAnnouncements.push('🗳️ Đã đến lúc bỏ phiếu treo cổ kẻ tình nghi!');
    this.transitionToPhase(
      room,
      'DAY_VOTING',
      room.settings.dayVotingDurationSec * 1000 + PHASE_ANIMATION_MS.dayAnnounce,
      () => this.resolveDayVoting(room),
    );
  }

  private resolveDayVoting(room: InternalRoomState): void {
    if (room.lynchCancelledToday) {
      room.systemAnnouncements.push('🕊️ Lệnh Hòa Bình có hiệu lực - Không có ai bị treo cổ hôm nay.');
      const win = checkWinCondition(room);
      if (win.hasWinner) this.finishGame(room, win);
      else this.startNextNight(room);
      return;
    }

    const tally = new Map<string, number>();
    let chiefTargetId: string | null = null;
    const isChiefDouble = room.settings.roleRules.village_chief_mode === 'double_vote';

    for (const p of room.players.values()) {
      if (!p.isAlive || p.isSpectatorModerator || !p.votedForUserId) continue;
      const weight = getPlayerVoteWeight(room, p);
      tally.set(p.votedForUserId, (tally.get(p.votedForUserId) ?? 0) + weight);
      if (p.roleId === 'village_chief') {
        chiefTargetId = p.votedForUserId;
      }
    }

    let maxVotes = 0;
    let topCandidates: string[] = [];
    for (const [targetId, count] of tally.entries()) {
      if (count > maxVotes) {
        maxVotes = count;
        topCandidates = [targetId];
      } else if (count === maxVotes) {
        topCandidates.push(targetId);
      }
    }

    let lynchedUserId: string | null = null;
    if (topCandidates.length === 1 && maxVotes > 0) {
      lynchedUserId = topCandidates[0]!;
    } else if (
      topCandidates.length > 1 &&
      !isChiefDouble &&
      chiefTargetId &&
      topCandidates.includes(chiefTargetId)
    ) {
      lynchedUserId = chiefTargetId;
    }

    if (!lynchedUserId) {
      room.systemAnnouncements.push('⚖️ Kết quả bỏ phiếu hòa hoặc không đủ phiếu - Hôm nay không ai bị treo cổ.');
      const win = checkWinCondition(room);
      if (win.hasWinner) {
        this.finishGame(room, win);
      } else {
        this.startNextNight(room);
      }
      return;
    }

    this.applyLynchResolution(room, lynchedUserId);
  }

  public sandboxQuickVote(
    room: InternalRoomState,
    actorUserId: string,
    targetUserId: string | null,
  ): { ok: true } | { ok: false; error: string } {
    if (!room.isSandbox) {
      return { ok: false, error: 'Chỉ dùng được trong Phòng Ảo Sandbox.' };
    }
    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Admin Quản trò mới được thao tác vote nhanh.' };
    }
    if (room.phase !== 'DAY_VOTING') {
      return { ok: false, error: 'Chỉ dùng được trong pha Bỏ phiếu ban ngày.' };
    }

    if (targetUserId === null) {
      room.systemAnnouncements.push('⚖️ Admin đã bỏ qua lượt bỏ phiếu hôm nay (không treo cổ ai).');
      const win = checkWinCondition(room);
      if (win.hasWinner) {
        this.finishGame(room, win);
      } else {
        this.startNextNight(room);
      }
      return { ok: true };
    }

    const target = room.players.get(targetUserId);
    if (!target || !target.isAlive || target.isSpectatorModerator || target.isSpectator) {
      return { ok: false, error: 'Mục tiêu treo cổ không hợp lệ.' };
    }

    room.systemAnnouncements.push(`⚡ Admin quyết định treo cổ nhanh ${target.displayName}!`);
    this.applyLynchResolution(room, targetUserId);
    return { ok: true };
  }

  private applyLynchResolution(room: InternalRoomState, lynchedUserId: string): void {
    // Bảo vệ bởi Hoa Bé Con (Flower Child)
    if (room.lynchProtectedUserId === lynchedUserId) {
      const saved = room.players.get(lynchedUserId);
      room.systemAnnouncements.push(
        `🌸 ${saved?.displayName ?? 'Người chơi'} được Hoa Bé Con che chở nên miễn nhiễm bị treo cổ hôm nay!`,
      );
      this.startNextNight(room);
      return;
    }

    // Kiểm tra Thằng Ngố hoặc Thợ Săn Người bị treo cổ
    const lynchWinCheck = checkWinCondition(room, { lynchedUserId });
    if (lynchWinCheck.hasWinner) {
      const lynchedPlayer = room.players.get(lynchedUserId);
      if (lynchedPlayer) {
        lynchedPlayer.isAlive = false;
        lynchedPlayer.deathInfo = { cause: 'lynch', dayNumber: room.dayNumber, seq: Date.now() };
      }
      room.systemAnnouncements.push(`🃏 ${lynchWinCheck.reason}`);
      this.finishGame(room, lynchWinCheck);
      return;
    }

    const deathRes = resolveDeaths(room, [{ userId: lynchedUserId, cause: 'lynch' }]);
    room.systemAnnouncements.push(...deathRes.announcements);

    if (deathRes.pendingHunterUserIds.length > 0) {
      const scratch = this.getScratch(room.roomId);
      scratch.pendingHunterQueue = [...deathRes.pendingHunterUserIds];
      scratch.hunterReturnPhase = 'NIGHT_NEXT';
      this.enterNextHunterShot(room);
      return;
    }

    const win = checkWinCondition(room);
    if (win.hasWinner) {
      this.finishGame(room, win);
    } else {
      this.startNextNight(room);
    }
  }

  private finishGame(
    room: InternalRoomState,
    winResult: Extract<WinCheckResult, { hasWinner: true }>,
  ): void {
    const winnerSet = new Set(winResult.winnerUserIds);
    const rankDeltas: Record<string, number> = {};
    const revealedRoles: Record<string, string> = {};

    const matchPlayersPayload: Array<{
      userId: string;
      roleId: string;
      finalFaction: string;
      isAliveAtEnd: boolean;
      isWinner: boolean;
      rankDelta: number;
    }> = [];

    for (const p of room.players.values()) {
      if (p.isSpectatorModerator || p.isSpectator) continue;
      const isWinner = winnerSet.has(p.userId);
      const delta = 0;
      rankDeltas[p.userId] = delta;
      revealedRoles[p.userId] = p.roleId ?? 'villager';

      matchPlayersPayload.push({
        userId: p.userId,
        roleId: p.roleId ?? 'villager',
        finalFaction: p.effectiveFaction ?? 'VILLAGER',
        isAliveAtEnd: p.isAlive,
        isWinner,
        rankDelta: delta,
      });
    }

    const summary: GameOverSummary = {
      winningFaction: winResult.winningFaction,
      reason: winResult.reason,
      winnerUserIds: winResult.winnerUserIds,
      rankDeltas,
      revealedRoles,
    };

    room.gameOverSummary = summary;
    room.systemAnnouncements.push(`🏆 KẾT THÚC TRẬN ĐẤU: ${winResult.reason}`);

    // Phòng Ảo Sandbox không lưu lịch sử trận & điểm vào database thật
    if (!room.isSandbox) {
      const host = Array.from(room.players.values()).find((p) => p.isHost);
      void getDatabaseRepository()
        .recordMatchResult({
          roomName: room.settings.roomName,
          hostUserId: host?.userId ?? null,
          hostMode: room.settings.hostMode,
          playerCount: matchPlayersPayload.length,
          winningFaction: winResult.winningFaction,
          startedAt: room.startedAt ?? new Date().toISOString(),
          endedAt: new Date().toISOString(),
          players: matchPlayersPayload,
        })
        .catch((err) => {
          console.error('[Engine] Failed saving match result:', err);
        });
    }

    this.transitionToPhase(
      room,
      'GAME_OVER',
      room.settings.postGameDurationSec * 1000,
      () => {
        const currentHost = Array.from(room.players.values()).find((p) => p.isHost);
        if (currentHost) {
          roomManager.resetRoomToLobby(room.roomId, currentHost.userId);
        }
      },
    );
  }

  private computeWolfVictim(room: InternalRoomState): string | null {
    return computeWolfVictimId(room);
  }

  private afterNightActionSubmitted(room: InternalRoomState, _onAllDone?: () => void): void {
    // Không kết thúc pha sớm: người chơi giữ/đổi lựa chọn đến hết giờ rồi xác nhận đồng loạt.
    roomManager.broadcastRoomState(room);
  }

  private hasAnyEligibleNightActor(room: InternalRoomState): boolean {
    for (const p of room.players.values()) {
      if (buildNightPromptForPlayer(room, p) !== null) {
        return true;
      }
    }
    return false;
  }

  private scheduleNightStageWithEmptyRandomDelay(
    room: InternalRoomState,
    phase: GamePhase,
    normalDurationSec: number,
    onComplete: () => void,
  ): void {
    room.phase = phase;
    room.actionLocked = false;
    const hasEligible = this.hasAnyEligibleNightActor(room);
    // Chỉ pha đêm đầu tiên của mỗi đêm được cộng thời gian hiệu ứng "trời tối"
    const scratch = this.getScratch(room.roomId);
    const introBonusMs = scratch.pendingNightIntroBonusMs;
    scratch.pendingNightIntroBonusMs = 0;

    if (room.settings.hostMode === 'MANUAL_MODERATOR') {
      if (room.phaseTimer) {
        clearTimeout(room.phaseTimer);
        room.phaseTimer = null;
      }
      room.phaseEndsAt = null;
      room.isWaitingManualAdvance = true;
      voiceController.enforcePhaseVoiceRules(room);
      roomManager.broadcastRoomState(room);
      roomManager.broadcastLobbyUpdate();
      return;
    }

    const durationMs =
      (hasEligible ? normalDurationSec * 1000 : this.getRandomEmptyStageDelayMs(room)) +
      introBonusMs;

    if (hasEligible) {
      this.transitionToPhaseWithLock(room, phase, durationMs, onComplete);
    } else {
      this.transitionToPhase(room, phase, durationMs, onComplete);
    }
  }

  private transitionToPhaseWithLock(
    room: InternalRoomState,
    phase: GamePhase,
    selectDurationMs: number,
    onResolve: () => void,
  ): void {
    this.transitionToPhase(room, phase, selectDurationMs, () => {
      this.enterActionLockWindow(room, onResolve);
    });
    this.getScratch(room.roomId).pendingResolveCallback = onResolve;
  }

  private enterActionLockWindow(
    room: InternalRoomState,
    onResolve: () => void,
  ): void {
    const scratch = this.getScratch(room.roomId);
    scratch.activeTimeoutCallback = null;
    scratch.pendingResolveCallback = null;
    room.actionLocked = true;
    room.phaseEndsAt = Date.now() + PHASE_ANIMATION_MS.actionResolve;
    roomManager.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      room.actionLocked = false;
      onResolve();
    }, PHASE_ANIMATION_MS.actionResolve);
  }

  private getRandomEmptyStageDelayMs(room: InternalRoomState): number {
    const min = room.settings.emptyStageDelayMinSec;
    const max = Math.max(min, room.settings.emptyStageDelayMaxSec);
    const randomSec = min + Math.random() * (max - min);
    return Math.round(randomSec * 1000);
  }

  private transitionToPhase(
    room: InternalRoomState,
    phase: GamePhase,
    autoDurationMs: number,
    onTimeout: () => void,
  ): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }

    room.phase = phase;
    room.actionLocked = false;
    voiceController.enforcePhaseVoiceRules(room);

    const scratch = this.getScratch(room.roomId);
    scratch.activeTimeoutCallback = onTimeout;
    scratch.pendingResolveCallback = null;

    if (room.settings.hostMode === 'MANUAL_MODERATOR') {
      room.phaseEndsAt = null;
      room.isWaitingManualAdvance = true;
    } else {
      room.isWaitingManualAdvance = false;
      room.phaseEndsAt = Date.now() + autoDurationMs;
      room.phaseTimer = setTimeout(() => {
        room.phaseTimer = null;
        scratch.activeTimeoutCallback = null;
        scratch.pendingResolveCallback = null;
        onTimeout();
      }, autoDurationMs);
    }

    roomManager.broadcastRoomState(room);
    roomManager.broadcastLobbyUpdate();
  }
}

export const gameEngine = new GameEngine();
