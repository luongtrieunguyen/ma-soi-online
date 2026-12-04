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

const DISCONNECT_GRACE_MS = 90_000;

function generateShortRoomId(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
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

  public bindIO(io: Server<ClientToServerEvents, ServerToClientEvents>): void {
    this.io = io;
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

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Trận đấu đã bắt đầu, không thể vào giữa chừng.' };
    }

    const currentSeats = getPlayingSeatCount(room);
    if (currentSeats >= room.settings.maxPlayers) {
      return { ok: false, error: 'Phòng đã đủ người chơi.' };
    }

    const usedSeats = new Set(
      Array.from(room.players.values())
        .filter((p) => !p.isSpectatorModerator)
        .map((p) => p.seatNumber),
    );
    let nextSeat = 1;
    while (usedSeats.has(nextSeat)) {
      nextSeat += 1;
    }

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
      this.userToRoom.delete(userId);
      return;
    }

    const player = room.players.get(userId);
    if (!player) {
      this.userToRoom.delete(userId);
      return;
    }

    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    if (player.micTimer) clearTimeout(player.micTimer);

    room.players.delete(userId);
    this.userToRoom.delete(userId);

    if (room.players.size === 0) {
      this.destroyRoom(room);
      return;
    }

    room.systemAnnouncements.push(`${player.displayName} đã rời phòng.`);

    // Chuyển quyền Host nếu chủ phòng rời đi
    if (player.isHost) {
      this.promoteNextHost(room);
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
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

        if (room.phase === 'LOBBY') {
          // Ở phòng chờ: cho 20s để F5 kịp quay lại trước khi xóa ghế
          player.disconnectTimer = setTimeout(() => {
            if (!player.isConnected) {
              this.leaveRoom(player.userId, room.roomId);
            }
          }, 20_000);
        } else {
          // Trong trận: giữ ghế 90s để reconnect
          player.disconnectTimer = setTimeout(() => {
            if (!player.isConnected && room.phase === 'GAME_OVER') {
              this.leaveRoom(player.userId, room.roomId);
            }
          }, DISCONNECT_GRACE_MS);
        }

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

    // Cho phép chỉnh thời gian mic & thời gian pha ngay trong trận
    if (patch.micDurationSec !== undefined) {
      room.settings.micDurationSec = clampNumber(patch.micDurationSec, 5, 300, room.settings.micDurationSec);
      voiceController.rescheduleActiveMicsOnDurationChange(room);
      room.systemAnnouncements.push(
        `Quản trò đã chỉnh thời gian giữ mic tối đa thành ${room.settings.micDurationSec} giây.`,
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
        180,
        room.settings.dayVotingDurationSec,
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

    // Các cấu hình bộ bài chỉ được chỉnh khi còn ở LOBBY
    if (room.phase === 'LOBBY') {
      const merged: Partial<RoomSettings> = {
        ...room.settings,
        ...patch,
      };
      const validation = validateAndNormalizeRoomSettings(merged);
      if (!validation.ok || !validation.normalizedSettings) {
        return { ok: false, error: validation.error ?? 'Cấu hình cập nhật không hợp lệ.' };
      }
      room.settings = validation.normalizedSettings;

      // Đồng bộ trạng thái Spectator Moderator nếu hostMode đổi ở Lobby
      const wantSpectator = room.settings.hostMode === 'MANUAL_MODERATOR';
      actor.isSpectatorModerator = wantSpectator;
      actor.isAlive = !wantSpectator;
      actor.seatNumber = wantSpectator ? 0 : Math.max(1, actor.seatNumber || 1);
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
    room.silverPowderTonight = false;
    room.lynchCancelledToday = false;
    room.lynchProtectedUserId = null;
    room.shadowVoteActiveToday = false;
    room.berserkActiveTonight = false;
    room.kittenInfectTonight = false;
    room.gameOverSummary = null;
    room.systemAnnouncements = ['Phòng đã sẵn sàng cho ván đấu mới.'];

    let seatCounter = 1;
    for (const player of room.players.values()) {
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
