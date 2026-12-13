import {
  ROLE_MAP,
  type ChatChannelType,
  type ModeratorNightTrackerItem,
  type NightActionPrompt,
  type PublicRoomSummary,
  type RoomPlayerView,
  type SanitizedRoomState,
} from '../../../shared/index';
import { buildDayPromptForPlayer, buildNightPromptForPlayer } from '../engine/nightPrompts';
import type { InternalPlayerState, InternalRoomState } from './types';

export function isWolfPackMember(player: InternalPlayerState): boolean {
  return (
    player.effectiveFaction === 'WEREWOLF' ||
    (player.roleId === 'lone_wolf' &&
      !player.isZombie &&
      !player.isCultMember &&
      !player.isBanditAccomplice)
  );
}

export function isNightPhase(phase: InternalRoomState['phase']): boolean {
  return phase === 'NIGHT_SETUP' || phase === 'NIGHT_MAIN' || phase === 'NIGHT_WITCH';
}

export function isDayPhase(phase: InternalRoomState['phase']): boolean {
  return (
    phase === 'MORNING_REVEAL' ||
    phase === 'HUNTER_SHOT' ||
    phase === 'DAY_SPEAKING' ||
    phase === 'DAY_VOTING'
  );
}

export function getPlayingSeatCount(room: InternalRoomState): number {
  let count = 0;
  for (const player of room.players.values()) {
    if (!player.isSpectatorModerator && !player.isSpectator) count += 1;
  }
  return count;
}

export function getSpectatorCount(room: InternalRoomState): number {
  let count = 0;
  for (const player of room.players.values()) {
    if (player.isSpectator && !player.isSpectatorModerator) count += 1;
  }
  return count;
}

export function serializePublicRoomSummary(room: InternalRoomState): PublicRoomSummary {
  const host = Array.from(room.players.values()).find((p) => p.isHost);
  return {
    roomId: room.roomId,
    roomName: room.settings.roomName,
    hostName: host?.displayName ?? 'Quản trò',
    hostMode: room.settings.hostMode,
    currentPlayers: getPlayingSeatCount(room),
    maxPlayers: room.settings.maxPlayers,
    spectatorCount: getSpectatorCount(room),
    maxSpectators: room.settings.maxSpectators,
    phase: room.phase,
    roleCounts: room.settings.roleCounts,
    roleRules: room.settings.roleRules,
  };
}

export function getAllowedChatChannelsForPlayer(
  room: InternalRoomState,
  viewer: InternalPlayerState,
): ChatChannelType[] {
  const channels: ChatChannelType[] = [];

  if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
    channels.push('public');
    if (viewer.isSpectatorModerator && room.settings.hostMode === 'MANUAL_MODERATOR') {
      channels.push('dm_mod');
    }
    return channels;
  }

  // Người đã chết hoặc khán giả xem trận có kênh chat người chết riêng
  if (!viewer.isAlive && !viewer.isSpectatorModerator) {
    channels.push('dead');
    if (room.settings.hostMode === 'MANUAL_MODERATOR') {
      channels.push('dm_mod');
    }
    // Hỗ trợ giao tiếp 1vs1 với Thầy Đồng vào ban đêm (chỉ người chơi đã chết, không áp dụng khán giả)
    if (isNightPhase(room.phase) && !viewer.isSpectator) {
      const mediumAlive = Array.from(room.players.values()).some(
        (p) => p.isAlive && p.roleId === 'medium',
      );
      if (mediumAlive) channels.push('dm_role');
    }
    return channels;
  }

  // Quản trò đứng ngoài quan sát
  if (viewer.isSpectatorModerator) {
    if (!isNightPhase(room.phase)) {
      channels.push('public');
    } else {
      channels.push('werewolf', 'night_group', 'dm_mod');
    }
    channels.push('dead');
    return channels;
  }

  // Người chơi còn sống vào Ban Ngày
  if (isDayPhase(room.phase)) {
    channels.push('public');
    return channels;
  }

  // Người chơi còn sống vào Ban Đêm: TẮT chat chung, chỉ mở kênh đặc biệt
  if (isNightPhase(room.phase)) {
    if (isWolfPackMember(viewer)) {
      channels.push('werewolf');
    }
    if (viewer.nightChatGroup && viewer.nightChatGroup !== 'werewolf') {
      channels.push('night_group');
    }
    if (viewer.loverPartnerUserId) {
      if (!channels.includes('night_group')) channels.push('night_group');
    }

    const roleDef = viewer.roleId ? ROLE_MAP[viewer.roleId] : undefined;
    if (
      roleDef?.can1v1Night ||
      viewer.jailedByUserId !== null ||
      viewer.jailTargetUserId !== null
    ) {
      channels.push('dm_role');
    }

    if (room.settings.hostMode === 'MANUAL_MODERATOR') {
      channels.push('dm_mod');
    }
  }

  return channels;
}

export function getViewableChatChannelsForPlayer(
  room: InternalRoomState,
  viewer: InternalPlayerState,
): ChatChannelType[] {
  const allowed = getAllowedChatChannelsForPlayer(room, viewer);

  // Người đã chết trong trận vẫn xem được Chat Chung (public) nhưng chỉ chat ở kênh được phép
  if (
    room.phase !== 'LOBBY' &&
    room.phase !== 'GAME_OVER' &&
    !viewer.isAlive &&
    !viewer.isSpectatorModerator
  ) {
    return Array.from(new Set<ChatChannelType>([...allowed, 'public']));
  }

  return allowed;
}

function canViewerSeePlayerRole(
  room: InternalRoomState,
  viewer: InternalPlayerState,
  target: InternalPlayerState,
): boolean {
  if (room.phase === 'LOBBY' || room.phase === 'ROLE_REVEAL') {
    return viewer.userId === target.userId || viewer.isSpectatorModerator;
  }
  if (room.phase === 'GAME_OVER') {
    return true;
  }
  if (viewer.isSpectatorModerator) {
    return true;
  }
  if (viewer.userId === target.userId) {
    return true;
  }
  if (!viewer.isAlive && room.settings.revealRolesToDead) {
    return true;
  }
  return false;
}

export function getPlayerVoteWeight(
  room: InternalRoomState,
  player: InternalPlayerState,
): number {
  let weight = 1;
  if (
    player.roleId === 'village_chief' &&
    room.settings.roleRules.village_chief_mode === 'double_vote'
  ) {
    weight = 2;
  } else if (player.roleId === 'mayor' && player.isRevealedPublicly) {
    weight = 2;
  }
  if (room.shadowVoteActiveToday && player.effectiveFaction === 'WEREWOLF') {
    weight += 1;
  }
  return weight;
}

function buildVoteCounts(room: InternalRoomState): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const player of room.players.values()) {
    if (!player.isAlive || player.isSpectatorModerator || !player.votedForUserId) continue;
    const weight = getPlayerVoteWeight(room, player);
    counts[player.votedForUserId] = (counts[player.votedForUserId] ?? 0) + weight;
  }
  return counts;
}

function buildWolfVoteCounts(room: InternalRoomState): Record<string, number> {
  const counts: Record<string, number> = {};
  if (room.phase !== 'NIGHT_MAIN') return counts;
  for (const [wolfId, targetId] of Object.entries(room.wolfVotes)) {
    const wolf = room.players.get(wolfId);
    if (!wolf || !wolf.isAlive) continue;
    counts[targetId] = (counts[targetId] ?? 0) + 1;
  }
  return counts;
}

export function computeWolfVictimId(room: InternalRoomState): string | null {
  const counts = new Map<string, number>();
  let totalWeight = 0;

  for (const [wolfId, targetId] of Object.entries(room.wolfVotes)) {
    const wolf = room.players.get(wolfId);
    if (!wolf || !wolf.isAlive) continue;
    if (wolf.roleId === 'wolf_seer' || wolf.roleId === 'guardian_wolf') continue;
    const target = room.players.get(targetId);
    if (!target || !target.isAlive) continue;
    const weight = wolf.roleId === 'alpha_werewolf' ? 1.5 : 1;
    totalWeight += weight;
    counts.set(targetId, (counts.get(targetId) ?? 0) + weight);
  }

  if (totalWeight <= 0) return null;

  let bestScore = 0;
  let bestIds: string[] = [];
  for (const [targetId, score] of counts.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestIds = [targetId];
    } else if (score === bestScore) {
      bestIds.push(targetId);
    }
  }

  if (bestIds.length !== 1) return null;
  return bestScore > totalWeight / 2 ? bestIds[0]! : null;
}

type ActionEffectKind =
  | 'seer'
  | 'hunter'
  | 'witch_heal'
  | 'witch_poison'
  | 'bodyguard'
  | 'werewolf';

function buildLockedPhaseActionEffects(
  room: InternalRoomState,
): Array<{ kind: ActionEffectKind; targetUserId: string }> {
  const effects: Array<{ kind: ActionEffectKind; targetUserId: string }> = [];
  for (const p of room.players.values()) {
    if (p.isSpectatorModerator || p.isSpectator || !p.isAlive || !p.roleId) continue;
    const prompt = buildNightPromptForPlayer(room, p);
    if (!prompt) continue;

    if (p.roleId === 'seer' || p.roleId === 'wolf_seer') {
      if (p.nightSelectedTargets[0]) {
        effects.push({ kind: 'seer', targetUserId: p.nightSelectedTargets[0] });
      }
      continue;
    }
    if (p.roleId === 'hunter') {
      if (p.nightSelectedTargets[0]) {
        effects.push({ kind: 'hunter', targetUserId: p.nightSelectedTargets[0] });
      }
      continue;
    }
    if (p.roleId === 'bodyguard' || p.roleId === 'guardian_wolf') {
      if (p.nightSelectedTargets[0]) {
        effects.push({ kind: 'bodyguard', targetUserId: p.nightSelectedTargets[0] });
      }
      continue;
    }
    if (p.roleId === 'witch' && room.phase === 'NIGHT_WITCH') {
      if (p.nightWitchHeal && p.nightWitchHealTargetId) {
        effects.push({ kind: 'witch_heal', targetUserId: p.nightWitchHealTargetId });
      }
      if (p.nightSelectedTargets[0]) {
        effects.push({ kind: 'witch_poison', targetUserId: p.nightSelectedTargets[0] });
      }
      continue;
    }
    if (p.roleId === 'lone_wolf' && p.loneWolfHuntTargetId) {
      effects.push({ kind: 'werewolf', targetUserId: p.loneWolfHuntTargetId });
    }
  }

  // Hiệu ứng Sói cắn chỉ xuất hiện trên duy nhất 1 người có > 50% số phiếu Sói; hòa/chưa quá bán thì không hiện.
  if (room.phase === 'NIGHT_MAIN') {
    const packVictimId = computeWolfVictimId(room);
    if (packVictimId) {
      effects.push({ kind: 'werewolf', targetUserId: packVictimId });
    }
  }

  return effects;
}

function buildModeratorTracker(room: InternalRoomState): ModeratorNightTrackerItem[] | undefined {
  if (!isNightPhase(room.phase)) return undefined;
  const items: ModeratorNightTrackerItem[] = [];
  for (const player of room.players.values()) {
    if (player.isSpectatorModerator || !player.isAlive || !player.roleId) continue;
    const hasNightActionNow = buildNightPromptForPlayer(room, player) !== null;
    const targetNames = player.nightSelectedTargets
      .map((id) => room.players.get(id)?.displayName ?? id)
      .join(', ');
    const huntSuffix =
      player.roleId === 'lone_wolf' && player.loneWolfHuntTargetId
        ? `Săn ẩn: ${room.players.get(player.loneWolfHuntTargetId)?.displayName ?? player.loneWolfHuntTargetId}`
        : '';
    const summary = [targetNames, huntSuffix].filter(Boolean).join(' | ');

    items.push({
      userId: player.userId,
      displayName: player.displayName,
      roleId: player.roleId,
      hasNightActionNow,
      isDone: player.nightActionDone,
      selectedSummary: summary || (player.nightActionDone ? 'Bỏ qua' : 'Chưa chọn'),
    });
  }
  return items;
}

export function serializeRoomForUser(
  room: InternalRoomState,
  viewerUserId: string,
  nightPrompt?: NightActionPrompt | null,
  options?: { skipSandboxBundle?: boolean },
): SanitizedRoomState {
  const viewer = room.players.get(viewerUserId);
  if (!viewer) {
    throw new Error(`Viewer ${viewerUserId} is not in room ${room.roomId}`);
  }
  const rawNightPrompt =
    nightPrompt !== undefined ? nightPrompt : buildNightPromptForPlayer(room, viewer);
  const resolvedNightPrompt: NightActionPrompt | null = rawNightPrompt
    ? {
        ...rawNightPrompt,
        selectedActionMode: rawNightPrompt.selectedActionMode ?? viewer.nightActionMode,
        ...(rawNightPrompt.roleId === 'lone_wolf'
          ? { loneWolfHuntTargetId: viewer.loneWolfHuntTargetId }
          : {}),
        witchHealSelected: rawNightPrompt.witchHealSelected ?? viewer.nightWitchHeal,
        witchHealTargetId:
          rawNightPrompt.witchHealTargetId ?? viewer.nightWitchHealTargetId,
        chosenFaction:
          rawNightPrompt.roleId === 'cursed_wolf' && viewer.nightActionDone
            ? viewer.effectiveFaction
            : null,
      }
    : null;

  const voteCounts = buildVoteCounts(room);
  const viewerCanSeeWolfVotes =
    room.phase === 'NIGHT_MAIN' && (isWolfPackMember(viewer) || viewer.isSpectatorModerator);
  const wolfVoteCounts = viewerCanSeeWolfVotes ? buildWolfVoteCounts(room) : {};
  const viewerIsWolfPack = isWolfPackMember(viewer);
  const players: RoomPlayerView[] = Array.from(room.players.values())
    .sort((a, b) => a.seatNumber - b.seatNumber)
    .map((p) => {
      const canSeeRole = canViewerSeePlayerRole(room, viewer, p);
      const isWolfTeammate =
        viewerIsWolfPack && isWolfPackMember(p) && p.userId !== viewer.userId;
      const isLoverPartner =
        Boolean(viewer.loverPartnerUserId) && viewer.loverPartnerUserId === p.userId;

      const view: RoomPlayerView = {
        userId: p.userId,
        displayName: p.displayName,
        avatarKey: p.avatarKey,
        seatNumber: p.seatNumber,
        isHost: p.isHost,
        isSpectatorModerator: p.isSpectatorModerator,
        isSpectator: p.isSpectator,
        ...(p.isBot ? { isBot: true } : {}),
        isAlive: p.isAlive,
        isConnected: p.isConnected,
        isMicOn: p.isMicOn,
        micEndsAt: p.micEndsAt,
        voteCount: voteCounts[p.userId] ?? 0,
        ...(viewerCanSeeWolfVotes && (wolfVoteCounts[p.userId] ?? 0) > 0
          ? { wolfVoteCount: wolfVoteCounts[p.userId] }
          : {}),
        votedForUserId: p.votedForUserId,
      };

      if (canSeeRole && p.roleId) {
        view.revealedRoleId = p.roleId;
      } else if (p.isRevealedPublicly && p.roleId) {
        view.revealedRoleId = p.roleId;
      }
      if (isWolfTeammate) {
        view.isWolfTeammate = true;
      }
      if (isLoverPartner) {
        view.isLoverPartner = true;
      }
      if (viewer.isSpectatorModerator && isNightPhase(room.phase)) {
        view.nightActionDone = p.nightActionDone;
        if (p.nightSelectedTargets.length > 0) {
          view.nightTargetLabel = p.nightSelectedTargets
            .map((id) => room.players.get(id)?.displayName ?? id)
            .join(', ');
        }
      }

      return view;
    });

  const state: SanitizedRoomState = {
    roomId: room.roomId,
    settings: room.settings,
    phase: room.phase,
    dayNumber: room.dayNumber,
    phaseEndsAt: room.phaseEndsAt,
    isWaitingManualAdvance: room.isWaitingManualAdvance,
    ...(room.actionLocked ? { actionLocked: true } : {}),
    players,
    myUserId: viewer.userId,
    myRoleId: viewer.roleId,
    myFaction: viewer.effectiveFaction,
    myIsAlive: viewer.isAlive,
    myIsModerator: viewer.isSpectatorModerator,
    myIsSpectator: viewer.isSpectator,
    ...(room.phase === 'LOBBY' || room.phase === 'GAME_OVER'
      ? {
          pendingSeatInviteUserIds: Array.from(room.pendingSeatInviteUserIds),
          pendingSeatRequestUserIds: Array.from(room.pendingSeatRequestUserIds),
        }
      : {}),
    nightPrompt: resolvedNightPrompt,
    dayPrompt: buildDayPromptForPlayer(room, viewer),
    skipSpeakingAgreedUserIds: Array.from(room.skipSpeakingAgreedUserIds),
    skipSpeakingRequiredCount: Array.from(room.players.values()).filter(
      (p) => !p.isSpectatorModerator && p.isAlive && p.isConnected,
    ).length,
    privateNotices: viewer.privateNotices.slice(-10),
    seerHistory: viewer.seerHistory,
    systemAnnouncements: room.systemAnnouncements.slice(-15),
    recentDeathUserIds: room.recentDeathUserIds,
    allowedChatChannels: getAllowedChatChannelsForPlayer(room, viewer),
    viewableChatChannels: getViewableChatChannelsForPlayer(room, viewer),
  };

  // Nguyên nhân chết: CHỈ gửi cho chính người chết, người khác không thấy
  if (!viewer.isAlive && viewer.deathInfo && room.phase !== 'LOBBY') {
    state.myDeath = viewer.deathInfo;
  }

  if (viewer.isSpectatorModerator) {
    const tracker = buildModeratorTracker(room);
    if (tracker) state.moderatorTracker = tracker;
  }

  if (
    !options?.skipSandboxBundle &&
    room.actionLocked &&
    isNightPhase(room.phase) &&
    (viewer.isSpectatorModerator || (room.isSandbox && viewer.isHost))
  ) {
    state.sandboxActionEffects = buildLockedPhaseActionEffects(room);
  }

  if (
    room.actionLocked &&
    room.phase === 'NIGHT_MAIN' &&
    (viewerIsWolfPack || viewer.isSpectatorModerator || (room.isSandbox && viewer.isHost))
  ) {
    state.wolfPackLockedVictimId = computeWolfVictimId(room);
  }

  if (room.phase === 'GAME_OVER' && room.gameOverSummary) {
    state.gameOverSummary = room.gameOverSummary;
  }

  if (room.isSandbox && viewer.isHost && !options?.skipSandboxBundle) {
    state.isSandbox = true;
    state.sandboxViewingNpcId = room.sandboxViewingNpcId ?? null;
    state.sandboxNpcs = Array.from(room.players.values())
      .filter((p) => p.isBot)
      .sort((a, b) => a.seatNumber - b.seatNumber)
      .map((npc) => ({
        userId: npc.userId,
        displayName: npc.displayName,
        seatNumber: npc.seatNumber,
        roleId: npc.roleId,
        isAlive: npc.isAlive,
        hasNightActionNow: buildNightPromptForPlayer(room, npc) !== null,
        nightActionDone: npc.nightActionDone,
        votedForUserId: npc.votedForUserId,
      }));

    if (room.sandboxViewingNpcId && room.players.has(room.sandboxViewingNpcId)) {
      state.sandboxPerspectiveState = serializeRoomForUser(
        room,
        room.sandboxViewingNpcId,
        undefined,
        { skipSandboxBundle: true },
      );
    } else {
      state.sandboxPerspectiveState = null;
    }
  }

  return state;
}
