import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  PublicRoomSummary,
  RoomSettings,
  ServerToClientEvents,
  UserProfile,
} from '../../../shared/index';
import { getAllowedChatChannelsForPlayer, getPlayingSeatCount, serializePublicRoomSummary, serializeRoomForUser } from './roomSerializer';
import { voiceController } from '../voice/voiceController';
import type { InternalPlayerState, InternalRoomState } from './types';
import { clampNumber, validateAndNormalizeRoomSettings } from './validation';

const DISCONNECT_TIMEOUT_MS = 10_000;

function generateShortRoomId(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export function findNextAvailableSeat(room: InternalRoomState, excludeUserId?: string): number {
  const usedSeats = new Set(
    Array.from(room.players.values())
      .filter((p) => !p.isSpectatorModerator && p.userId !== excludeUserId && p.seatNumber > 0)
      .map((p) => p.seatNumber),
  );
  let nextSeat = 1;
  while (usedSeats.has(nextSeat)) {
    nextSeat += 1;
  }
  return nextSeat;
}

export function createInitialPlayerState(params: {
  user: UserProfile;
  socketId: string;
  seatNumber: number;
  isHost: boolean;
  isSpectatorModerator: boolean;
}): InternalPlayerState {
  return {
    userId: params.user.id,
    displayName: params.user.displayName,
    avatarKey: params.user.avatarKey,
    socketId: params.socketId,
    seatNumber: params.seatNumber,
    isHost: params.isHost,
    isSpectatorModerator: params.isSpectatorModerator,
    isAlive: !params.isSpectatorModerator,
    isConnected: true,
    disconnectTimer: null,
    isMicOn: false,
    micEndsAt: null,
    micTimer: null,
    roleId: null,
    originalRoleId: null,
    effectiveFaction: null,
    nightChatGroup: null,
    votedForUserId: null,
    seerHistory: [],
    privateNotices: [],
    nightActionDone: false,
    nightSelectedTargets: [],
    nightActionMode: null,
    dayActionUsedToday: false,
    roleCharges: {},
    witchHealAvailable: false,
    witchPoisonAvailable: false,
    protectedLastNightUserId: null,
    jailTargetUserId: null,
    jailedByUserId: null,
    loverPartnerUserId: null,
    elderExtraLife: false,
    isHypnotized: false,
    isSilencedToday: false,
    markedTargetUserId: null,
    isRevealedPublicly: false,
    isNightBlocked: false,
    shamanFramedTonight: false,
    pendingDelayedDeathNight: null,
    dousedByArsonist: false,
    bombedExplodesOnNight: null,
    isZombie: false,
    isCultMember: false,
    isBanditAccomplice: false,
    illusionedByIllusionist: false,
    headhunterTargetUserId: null,
    cannibalHungerStacks: 0,
    trapTargetUserId: null,
    copiedDeadRoleUserId: null,
    visitingTargetUserId: null,
  };
}

export class RoomManager {
  private rooms = new Map<string, InternalRoomState>();
  private userToRoom = new Map<string, string>();
  private io: Server<ClientToServerEvents, ServerToClientEvents> | null = null;
  private onPlayerRemovedDuringMatch: ((room: InternalRoomState, removedUserId: string) => void) | null =
    null;

  public bindIO(io: Server<ClientToServerEvents, ServerToClientEvents>): void {
    this.io = io;
  }

  public setOnPlayerRemovedDuringMatch(
    handler: (room: InternalRoomState, removedUserId: string) => void,
  ): void {
    this.onPlayerRemovedDuringMatch = handler;
  }

  public getRoom(roomId: string): InternalRoomState | undefined {
    return this.rooms.get(roomId);
  }

  public getUserRoomId(userId: string): string | undefined {
    return this.userToRoom.get(userId);
  }

  public listPublicRooms(): PublicRoomSummary[] {
    return Array.from(this.rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializePublicRoomSummary);
  }

  public createRoom(
    hostUser: UserProfile,
    socketId: string,
    rawSettings: Partial<RoomSettings>,
  ): { ok: true; room: InternalRoomState } | { ok: false; error: string } {
    const existingRoomId = this.userToRoom.get(hostUser.id);
    if (existingRoomId) {
      this.leaveRoom(hostUser.id, existingRoomId);
    }

    const validation = validateAndNormalizeRoomSettings(rawSettings);
    if (!validation.ok || !validation.normalizedSettings) {
      return { ok: false, error: validation.error ?? 'Cấu hình phòng không hợp lệ.' };
    }

    let roomId = generateShortRoomId();
    while (this.rooms.has(roomId)) {
      roomId = generateShortRoomId();
    }

    const isSpectatorModerator = validation.normalizedSettings.hostMode === 'MANUAL_MODERATOR';
    const hostPlayer = createInitialPlayerState({
      user: hostUser,
      socketId,
      seatNumber: isSpectatorModerator ? 0 : 1,
      isHost: true,
      isSpectatorModerator,
    });

    const room: InternalRoomState = {
      roomId,
      settings: validation.normalizedSettings,
      phase: 'LOBBY',
      dayNumber: 0,
      phaseEndsAt: null,
      isWaitingManualAdvance: false,
      phaseTimer: null,
      players: new Map([[hostUser.id, hostPlayer]]),
      chatMessages: [],
      systemAnnouncements: [
        `${hostUser.displayName} đã tạo phòng "${validation.normalizedSettings.roomName}".`,
      ],
      startedAt: null,
      pendingWolfVictimId: null,
      wolfVotes: {},
      wolfDoubleKillTonight: false,
      villagerSkillsDisabled: false,
      pendingHunterUserId: null,
      skipSpeakingAgreedUserIds: new Set<string>(),
      silverPowderTonight: false,
      lynchCancelledToday: false,
      lynchProtectedUserId: null,
      shadowVoteActiveToday: false,
      berserkActiveTonight: false,
      kittenInfectTonight: false,
      gameOverSummary: null,
      createdAt: Date.now(),
    };

    this.rooms.set(roomId, room);
    this.userToRoom.set(hostUser.id, roomId);
    this.broadcastLobbyUpdate();

    return { ok: true, room };
  }

  public joinRoom(
    user: UserProfile,
    socketId: string,
    roomId: string,
  ): { ok: true; room: InternalRoomState; isReconnect: boolean } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Phòng không tồn tại hoặc đã giải tán.' };
    }

    const existingPlayer = room.players.get(user.id);
    if (existingPlayer) {
      if (existingPlayer.disconnectTimer) {
        clearTimeout(existingPlayer.disconnectTimer);
        existingPlayer.disconnectTimer = null;
      }
      existingPlayer.socketId = socketId;
      existingPlayer.displayName = user.displayName;
      existingPlayer.avatarKey = user.avatarKey;
      existingPlayer.isConnected = true;
      this.userToRoom.set(user.id, roomId);
      this.broadcastRoomState(room);
      return { ok: true, room, isReconnect: true };
    }

    // Nếu người chơi đang ở phòng khác thì rời phòng cũ trước
    const previousRoomId = this.userToRoom.get(user.id);
    if (previousRoomId && previousRoomId !== roomId) {
      this.leaveRoom(user.id, previousRoomId);
    }

    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Trận đấu đang diễn ra, không thể vào giữa chừng.' };
    }

    const currentSeats = getPlayingSeatCount(room);
    if (currentSeats >= room.settings.maxPlayers) {
      return { ok: false, error: 'Phòng đã đủ người chơi.' };
    }

    const nextSeat = findNextAvailableSeat(room);

    const player = createInitialPlayerState({
      user,
      socketId,
      seatNumber: nextSeat,
      isHost: false,
      isSpectatorModerator: false,
    });

    room.players.set(user.id, player);
    room.systemAnnouncements.push(`${user.displayName} đã tham gia phòng.`);
    this.userToRoom.set(user.id, roomId);

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();

    return { ok: true, room, isReconnect: false };
  }

  public leaveRoom(userId: string, roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) {
      if (this.userToRoom.get(userId) === roomId) {
        this.userToRoom.delete(userId);
      }
      return;
    }

    const player = room.players.get(userId);
    if (!player) {
      if (this.userToRoom.get(userId) === roomId) {
        this.userToRoom.delete(userId);
      }
      return;
    }

    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    if (player.micTimer) clearTimeout(player.micTimer);

    room.players.delete(userId);
    if (this.userToRoom.get(userId) === roomId) {
      this.userToRoom.delete(userId);
    }

    if (room.players.size === 0) {
      this.destroyRoom(room);
      return;
    }

    room.systemAnnouncements.push(`${player.displayName} đã rời phòng.`);

    // Chuyển quyền Host nếu chủ phòng rời đi
    if (player.isHost) {
      this.promoteNextHost(room);
    }

    room.skipSpeakingAgreedUserIds.delete(userId);

    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      this.onPlayerRemovedDuringMatch?.(room, userId);
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
  }

  public removeUserFromAllRooms(userId: string): void {
    this.userToRoom.delete(userId);
    for (const room of Array.from(this.rooms.values())) {
      if (room.players.has(userId)) {
        this.leaveRoom(userId, room.roomId);
      }
    }
  }

  public kickPlayer(
    roomId: string,
    actorUserId: string,
    targetUserId: string,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Quản trò / Chủ phòng mới có quyền kick người chơi.' };
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Chỉ có thể kick người chơi khi đang ở phòng chờ hoặc tổng kết.' };
    }
    if (targetUserId === actorUserId) {
      return { ok: false, error: 'Không thể tự kick chính mình.' };
    }

    const target = room.players.get(targetUserId);
    if (!target) {
      return { ok: false, error: 'Người chơi không có trong phòng.' };
    }

    const targetSocketId = target.socketId;
    if (target.disconnectTimer) clearTimeout(target.disconnectTimer);
    if (target.micTimer) clearTimeout(target.micTimer);

    room.players.delete(targetUserId);
    this.userToRoom.delete(targetUserId);
    room.systemAnnouncements.push(`🚫 ${target.displayName} đã bị Quản trò mời ra khỏi phòng.`);

    if (targetSocketId && this.io) {
      this.io.to(targetSocketId).emit('room:kicked_to_lobby', {
        reason: 'Bạn đã bị Quản trò mời ra khỏi phòng.',
      });
      const sock = this.io.sockets?.sockets?.get(targetSocketId);
      if (sock) {
        void sock.leave(`room:${roomId}`);
        void sock.join('lobby');
        delete sock.data.roomId;
      }
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true };
  }

  public handleSocketDisconnect(socketId: string): void {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.socketId !== socketId) continue;

        player.isConnected = false;
        player.socketId = null;
        if (player.isMicOn) {
          player.isMicOn = false;
          player.micEndsAt = null;
          if (player.micTimer) {
            clearTimeout(player.micTimer);
            player.micTimer = null;
          }
        }

        if (player.disconnectTimer) {
          clearTimeout(player.disconnectTimer);
        }

        // Mất kết nối quá 10 giây -> tự động off và out ra khỏi tất cả phòng
        player.disconnectTimer = setTimeout(() => {
          if (!player.isConnected) {
            room.systemAnnouncements.push(
              `🔌 ${player.displayName} mất kết nối quá 10 giây và đã bị đưa ra khỏi phòng.`,
            );
            this.removeUserFromAllRooms(player.userId);
          }
        }, DISCONNECT_TIMEOUT_MS);

        this.broadcastRoomState(room);
        return;
      }
    }
  }

  public updateSettingsInRoom(
    roomId: string,
    actorUserId: string,
    patch: Partial<RoomSettings>,
  ): { ok: true; room: InternalRoomState } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Quản trò / Chủ phòng mới được chỉnh cài đặt.' };
    }

    // Cho phép chỉnh thời gian mic & thời gian các pha ngay trong trận
    const nextMicUnlimited =
      patch.micUnlimited !== undefined
        ? Boolean(patch.micUnlimited)
        : room.settings.micUnlimited;

    if (
      !nextMicUnlimited &&
      patch.micDurationSec !== undefined &&
      Number(patch.micDurationSec) > 300
    ) {
      return {
        ok: false,
        error: 'Thời gian bật mic tối đa là 300 giây (hoặc bật chế độ Mic vĩnh viễn).',
      };
    }

    if (patch.micUnlimited !== undefined || patch.micDurationSec !== undefined) {
      room.settings.micUnlimited = nextMicUnlimited;
      if (patch.micDurationSec !== undefined) {
        room.settings.micDurationSec = clampNumber(
          patch.micDurationSec,
          5,
          300,
          room.settings.micDurationSec,
        );
      }
      voiceController.rescheduleActiveMicsOnDurationChange(room);
      room.systemAnnouncements.push(
        room.settings.micUnlimited
          ? 'Quản trò đã bật chế độ Mic vĩnh viễn (không giới hạn thời gian).'
          : `Quản trò đã chỉnh thời gian giữ mic tối đa thành ${room.settings.micDurationSec} giây.`,
      );
    }

    if (patch.daySpeakingDurationSec !== undefined) {
      room.settings.daySpeakingDurationSec = clampNumber(
        patch.daySpeakingDurationSec,
        20,
        600,
        room.settings.daySpeakingDurationSec,
      );
    }
    if (patch.dayVotingDurationSec !== undefined) {
      room.settings.dayVotingDurationSec = clampNumber(
        patch.dayVotingDurationSec,
        15,
        240,
        room.settings.dayVotingDurationSec,
      );
    }
    if (patch.nightStageDurationSec !== undefined) {
      room.settings.nightStageDurationSec = clampNumber(
        patch.nightStageDurationSec,
        15,
        240,
        room.settings.nightStageDurationSec,
      );
    }
    if (patch.witchStageDurationSec !== undefined) {
      room.settings.witchStageDurationSec = clampNumber(
        patch.witchStageDurationSec,
        10,
        120,
        room.settings.witchStageDurationSec,
      );
    }
    if (patch.postGameDurationSec !== undefined) {
      room.settings.postGameDurationSec = clampNumber(
        patch.postGameDurationSec,
        15,
        300,
        room.settings.postGameDurationSec,
      );
    }
    if (patch.allowModNightVoice !== undefined) {
      room.settings.allowModNightVoice = Boolean(patch.allowModNightVoice);
      voiceController.enforcePhaseVoiceRules(room);
    }
    if (patch.revealRolesToDead !== undefined) {
      room.settings.revealRolesToDead = Boolean(patch.revealRolesToDead);
    }

    // Cho phép chỉnh bộ Role / Luật biến thể ở LOBBY và sau khi kết thúc trận (GAME_OVER)
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
      const hasDeckOrRuleChanges =
        patch.roleCounts !== undefined ||
        patch.maxPlayers !== undefined ||
        patch.hostMode !== undefined ||
        patch.roleRules !== undefined ||
        patch.roomName !== undefined;

      if (hasDeckOrRuleChanges) {
        const merged: Partial<RoomSettings> = {
          ...room.settings,
          ...patch,
        };
        const validation = validateAndNormalizeRoomSettings(merged);
        if (!validation.ok || !validation.normalizedSettings) {
          return { ok: false, error: validation.error ?? 'Cấu hình cập nhật không hợp lệ.' };
        }

        const wantSpectator = validation.normalizedSettings.hostMode === 'MANUAL_MODERATOR';
        const hostAddsPlayingSeat = actor.isSpectatorModerator && !wantSpectator ? 1 : 0;
        const requiredSeats = getPlayingSeatCount(room) + hostAddsPlayingSeat;

        if (validation.normalizedSettings.maxPlayers < requiredSeats) {
          return {
            ok: false,
            error: `Số người chơi (${validation.normalizedSettings.maxPlayers}) không đủ chỗ (cần ít nhất ${requiredSeats} ghế).`,
          };
        }

        room.settings = validation.normalizedSettings;

        if (room.phase === 'LOBBY') {
          actor.isSpectatorModerator = wantSpectator;
          actor.isAlive = !wantSpectator;
          if (wantSpectator) {
            actor.seatNumber = 0;
          } else if (actor.seatNumber <= 0) {
            actor.seatNumber = findNextAvailableSeat(room, actor.userId);
          }
        }
        room.systemAnnouncements.push('🃏 Quản trò đã cập nhật bộ Role / cài đặt phòng.');
      }
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true, room };
  }

  public resetRoomToLobby(
    roomId: string,
    actorUserId: string,
  ): { ok: true; room: InternalRoomState } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có thể bắt đầu ván mới.' };
    }

    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }

    room.phase = 'LOBBY';
    room.dayNumber = 0;
    room.phaseEndsAt = null;
    room.isWaitingManualAdvance = false;
    room.startedAt = null;
    room.pendingWolfVictimId = null;
    room.wolfVotes = {};
    room.wolfDoubleKillTonight = false;
    room.villagerSkillsDisabled = false;
    room.pendingHunterUserId = null;
    room.skipSpeakingAgreedUserIds.clear();
    room.silverPowderTonight = false;
    room.lynchCancelledToday = false;
    room.lynchProtectedUserId = null;
    room.shadowVoteActiveToday = false;
    room.berserkActiveTonight = false;
    room.kittenInfectTonight = false;
    room.gameOverSummary = null;
    room.systemAnnouncements = ['Phòng đã sẵn sàng cho ván đấu mới.'];

    const wantModSpectator = room.settings.hostMode === 'MANUAL_MODERATOR';
    let seatCounter = 1;
    for (const player of room.players.values()) {
      if (player.isHost) {
        player.isSpectatorModerator = wantModSpectator;
      } else {
        player.isSpectatorModerator = false;
      }
      player.isAlive = !player.isSpectatorModerator;
      player.seatNumber = player.isSpectatorModerator ? 0 : seatCounter++;
      player.roleId = null;
      player.originalRoleId = null;
      player.effectiveFaction = null;
      player.nightChatGroup = null;
      player.votedForUserId = null;
      player.seerHistory = [];
      player.privateNotices = [];
      player.nightActionDone = false;
      player.nightSelectedTargets = [];
      player.nightActionMode = null;
      player.dayActionUsedToday = false;
      player.roleCharges = {};
      player.witchHealAvailable = false;
      player.witchPoisonAvailable = false;
      player.protectedLastNightUserId = null;
      player.jailTargetUserId = null;
      player.jailedByUserId = null;
      player.loverPartnerUserId = null;
      player.elderExtraLife = false;
      player.isHypnotized = false;
      player.isSilencedToday = false;
      player.markedTargetUserId = null;
      player.isRevealedPublicly = false;
      player.isNightBlocked = false;
      player.shamanFramedTonight = false;
      player.pendingDelayedDeathNight = null;
      player.dousedByArsonist = false;
      player.bombedExplodesOnNight = null;
      player.isZombie = false;
      player.isCultMember = false;
      player.isBanditAccomplice = false;
      player.illusionedByIllusionist = false;
      player.headhunterTargetUserId = null;
      player.cannibalHungerStacks = 0;
      player.trapTargetUserId = null;
      player.copiedDeadRoleUserId = null;
      player.visitingTargetUserId = null;
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true, room };
  }

  private promoteNextHost(room: InternalRoomState): void {
    const remaining = Array.from(room.players.values()).sort(
      (a, b) => a.seatNumber - b.seatNumber,
    );
    const nextHost = remaining[0];
    if (!nextHost) return;
    nextHost.isHost = true;
    if (room.settings.hostMode === 'MANUAL_MODERATOR' && room.phase === 'LOBBY') {
      nextHost.isSpectatorModerator = true;
      nextHost.isAlive = false;
      nextHost.seatNumber = 0;
    }
    room.systemAnnouncements.push(`${nextHost.displayName} đã trở thành Chủ phòng mới.`);
  }

  private destroyRoom(room: InternalRoomState): void {
    if (room.phaseTimer) clearTimeout(room.phaseTimer);
    for (const player of room.players.values()) {
      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      if (player.micTimer) clearTimeout(player.micTimer);
    }
    this.rooms.delete(room.roomId);
    this.broadcastLobbyUpdate();
  }

  public broadcastRoomState(room: InternalRoomState): void {
    if (!this.io) return;
    for (const player of room.players.values()) {
      if (!player.socketId || !player.isConnected) continue;
      const sanitized = serializeRoomForUser(room, player.userId);
      this.io.to(player.socketId).emit('room:state', sanitized);
    }
  }

  public broadcastLobbyUpdate(): void {
    if (!this.io) return;
    this.io.to('lobby').emit('lobby:rooms_updated', this.listPublicRooms());
  }

  public getAllowedChannels(room: InternalRoomState, userId: string) {
    const player = room.players.get(userId);
    if (!player) return [];
    return getAllowedChatChannelsForPlayer(room, player);
  }
}

export const roomManager = new RoomManager();
