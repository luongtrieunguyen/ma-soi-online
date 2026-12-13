import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  PublicRoomSummary,
  RoomSettings,
  ServerToClientEvents,
  UserProfile,
} from '../../../shared/index';
import {
  getAllowedChatChannelsForPlayer,
  getPlayingSeatCount,
  getSpectatorCount,
  serializePublicRoomSummary,
  serializeRoomForUser,
} from './roomSerializer';
import { voiceController } from '../voice/voiceController';
import type { InternalPlayerState, InternalRoomState } from './types';
import { clampNumber, validateAndNormalizeRoomSettings } from './validation';

const LOBBY_DISCONNECT_TIMEOUT_MS = 15_000;
const MATCH_DISCONNECT_TIMEOUT_MS = 30_000;

function generateShortRoomId(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export function findNextAvailableSeat(room: InternalRoomState, excludeUserId?: string): number {
  const usedSeats = new Set(
    Array.from(room.players.values())
      .filter(
        (p) =>
          !p.isSpectatorModerator &&
          !p.isSpectator &&
          p.userId !== excludeUserId &&
          p.seatNumber > 0,
      )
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
  isSpectator?: boolean;
  isBot?: boolean;
}): InternalPlayerState {
  const isSpectator = Boolean(params.isSpectator);
  return {
    userId: params.user.id,
    displayName: params.user.displayName,
    avatarKey: params.user.avatarKey,
    socketId: params.socketId,
    seatNumber: params.seatNumber,
    isHost: params.isHost,
    isSpectatorModerator: params.isSpectatorModerator,
    isSpectator,
    isBot: Boolean(params.isBot),
    isAlive: !params.isSpectatorModerator && !isSpectator,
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
    deathInfo: null,
    privateNotices: [],
    nightActionDone: false,
    nightSelectedTargets: [],
    nightActionMode: null,
    loneWolfHuntTargetId: null,
    nightWitchHeal: false,
    nightWitchHealTargetId: null,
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
      .filter((room) => !room.isSandbox)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializePublicRoomSummary);
  }

  private createSandboxBot(roomId: string, seatNumber: number): InternalPlayerState {
    const avatarIdx = ((seatNumber - 1) % 8) + 1;
    const now = new Date().toISOString();
    return createInitialPlayerState({
      user: {
        id: `npc_${roomId}_${seatNumber}`,
        displayName: `NPC ${seatNumber}`,
        avatarKey: `avatar-${avatarIdx}`,
        rankPoints: 1000,
        gamesPlayed: 0,
        gamesWon: 0,
        createdAt: now,
        lastSeenAt: now,
      },
      socketId: '',
      seatNumber,
      isHost: false,
      isSpectatorModerator: false,
      isSpectator: false,
      isBot: true,
    });
  }

  private syncSandboxBots(room: InternalRoomState): void {
    if (!room.isSandbox) return;
    for (const [uid, p] of room.players.entries()) {
      if (p.isBot) {
        room.players.delete(uid);
      }
    }
    for (let seat = 1; seat <= room.settings.maxPlayers; seat += 1) {
      const bot = this.createSandboxBot(room.roomId, seat);
      room.players.set(bot.userId, bot);
    }
  }

  public createRoom(
    hostUser: UserProfile,
    socketId: string,
    rawSettings: Partial<RoomSettings>,
    options?: { isSandbox?: boolean },
  ): { ok: true; room: InternalRoomState } | { ok: false; error: string } {
    const existingRoomId = this.userToRoom.get(hostUser.id);
    if (existingRoomId) {
      this.leaveRoom(hostUser.id, existingRoomId);
    }

    const isSandbox = Boolean(options?.isSandbox);
    const inputSettings: Partial<RoomSettings> = isSandbox
      ? {
          ...rawSettings,
          hostMode: 'MANUAL_MODERATOR',
          roomName: rawSettings.roomName?.trim() || 'Phòng Ảo Sandbox',
        }
      : rawSettings;

    const validation = validateAndNormalizeRoomSettings(inputSettings);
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
      actionLocked: false,
      phaseTimer: null,
      players: new Map([[hostUser.id, hostPlayer]]),
      chatMessages: [],
      systemAnnouncements: [
        isSandbox
          ? `🧪 ${hostUser.displayName} đã mở Phòng Ảo Sandbox (${validation.normalizedSettings.maxPlayers} NPC).`
          : `${hostUser.displayName} đã tạo phòng "${validation.normalizedSettings.roomName}".`,
      ],
      startedAt: null,
      pendingWolfVictimId: null,
      pendingNightVictimIds: null,
      wolfVotes: {},
      wolfDoubleKillTonight: false,
      villagerSkillsDisabled: false,
      pendingHunterUserId: null,
      skipSpeakingAgreedUserIds: new Set<string>(),
      pendingSeatInviteUserIds: new Set<string>(),
      pendingSeatRequestUserIds: new Set<string>(),
      silverPowderTonight: false,
      lynchCancelledToday: false,
      lynchProtectedUserId: null,
      shadowVoteActiveToday: false,
      berserkActiveTonight: false,
      kittenInfectTonight: false,
      recentDeathUserIds: [],
      isSandbox,
      sandboxViewingNpcId: null,
      gameOverSummary: null,
      createdAt: Date.now(),
    };

    if (isSandbox) {
      this.syncSandboxBots(room);
    }

    this.rooms.set(roomId, room);
    this.userToRoom.set(hostUser.id, roomId);
    this.broadcastLobbyUpdate();

    return { ok: true, room };
  }

  public joinRoom(
    user: UserProfile,
    socketId: string,
    roomId: string,
    options?: { asSpectator?: boolean },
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

    if (room.isSandbox) {
      return { ok: false, error: 'Đây là Phòng Ảo Sandbox riêng của Admin.' };
    }

    // Nếu người chơi đang ở phòng khác thì rời phòng cũ trước
    const previousRoomId = this.userToRoom.get(user.id);
    if (previousRoomId && previousRoomId !== roomId) {
      this.leaveRoom(user.id, previousRoomId);
    }

    const currentSeats = getPlayingSeatCount(room);
    const isLobby = room.phase === 'LOBBY';
    const isPostGame = room.phase === 'GAME_OVER';
    const joinAsSpectator =
      Boolean(options?.asSpectator) ||
      (!isLobby && !isPostGame) ||
      currentSeats >= room.settings.maxPlayers;

    if (joinAsSpectator) {
      if (room.settings.maxSpectators <= 0) {
        return {
          ok: false,
          error:
            (isLobby || isPostGame) && currentSeats >= room.settings.maxPlayers
              ? 'Phòng đã đủ người chơi và không mở chỗ khán giả.'
              : 'Phòng này không cho phép khán giả vào xem.',
        };
      }
      if (getSpectatorCount(room) >= room.settings.maxSpectators) {
        return {
          ok: false,
          error: `Phòng xem trận đã đạt tối đa (${room.settings.maxSpectators} khán giả).`,
        };
      }
      const spectator = createInitialPlayerState({
        user,
        socketId,
        seatNumber: 0,
        isHost: false,
        isSpectatorModerator: false,
        isSpectator: true,
      });

      room.players.set(user.id, spectator);
      room.systemAnnouncements.push(`${user.displayName} đã vào xem trận.`);
      this.userToRoom.set(user.id, roomId);

      this.broadcastRoomState(room);
      this.broadcastLobbyUpdate();

      return { ok: true, room, isReconnect: false };
    }

    const nextSeat = findNextAvailableSeat(room);

    const player = createInitialPlayerState({
      user,
      socketId,
      seatNumber: nextSeat,
      isHost: false,
      isSpectatorModerator: false,
      isSpectator: false,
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

    const remainingNonSpectators = Array.from(room.players.values()).filter(
      (p) => !p.isSpectator && !p.isBot,
    );

    if (room.players.size === 0 || remainingNonSpectators.length === 0) {
      this.dissolveRoomAndNotify(
        room,
        player.isHost
          ? 'Chủ phòng đã thoát, phòng đã được giải tán.'
          : 'Không còn người chơi trong phòng, phòng đã được giải tán.',
      );
      return;
    }

    room.systemAnnouncements.push(`${player.displayName} đã rời phòng.`);

    // Chuyển quyền Host nếu chủ phòng rời đi
    if (player.isHost) {
      this.promoteNextHost(room);
    }

    room.skipSpeakingAgreedUserIds.delete(userId);
    room.pendingSeatInviteUserIds.delete(userId);
    room.pendingSeatRequestUserIds.delete(userId);

    if (
      !player.isSpectator &&
      !player.isSpectatorModerator &&
      room.phase !== 'LOBBY' &&
      room.phase !== 'GAME_OVER'
    ) {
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
    room.pendingSeatInviteUserIds.delete(targetUserId);
    room.pendingSeatRequestUserIds.delete(targetUserId);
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

  public movePlayerToSpectator(
    roomId: string,
    actorUserId: string,
    targetUserId: string,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };
    if (room.isSandbox) return { ok: false, error: 'Không áp dụng trong Phòng Ảo Sandbox.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có quyền chuyển người chơi thành khán giả.' };
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Chỉ có thể chuyển thành khán giả khi không đang trong trận.' };
    }
    if (targetUserId === actorUserId) {
      return { ok: false, error: 'Không thể tự chuyển chính mình.' };
    }

    const target = room.players.get(targetUserId);
    if (!target || target.isSpectator || target.isSpectatorModerator || target.isBot) {
      return { ok: false, error: 'Chỉ có thể chuyển người chơi đang ngồi ghế.' };
    }
    if (getSpectatorCount(room) >= room.settings.maxSpectators) {
      return {
        ok: false,
        error: `Số lượng khán giả đã đạt tối đa (${room.settings.maxSpectators}).`,
      };
    }

    target.isSpectator = true;
    target.isAlive = false;
    target.seatNumber = 0;
    room.pendingSeatInviteUserIds.delete(targetUserId);
    room.pendingSeatRequestUserIds.delete(targetUserId);
    room.systemAnnouncements.push(`${target.displayName} đã được chuyển thành khán giả.`);

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true };
  }

  public inviteSpectatorToSeat(
    roomId: string,
    actorUserId: string,
    targetUserId: string,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có quyền mời khán giả lên chơi.' };
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Chỉ có thể mời khán giả lên ghế khi không đang trong trận.' };
    }

    const target = room.players.get(targetUserId);
    if (!target || !target.isSpectator || target.isSpectatorModerator) {
      return { ok: false, error: 'Người này hiện không phải là khán giả.' };
    }
    if (getPlayingSeatCount(room) >= room.settings.maxPlayers) {
      return { ok: false, error: 'Phòng đã đủ người chơi, chưa có ghế trống.' };
    }

    room.pendingSeatInviteUserIds.add(targetUserId);
    this.broadcastRoomState(room);
    return { ok: true };
  }

  public respondSeatInvite(
    roomId: string,
    userId: string,
    accept: boolean,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const player = room.players.get(userId);
    if (!player || !player.isSpectator || player.isSpectatorModerator) {
      return { ok: false, error: 'Bạn không ở trạng thái khán giả.' };
    }
    if (!room.pendingSeatInviteUserIds.has(userId)) {
      return { ok: false, error: 'Lời mời lên ghế đã hết hạn.' };
    }

    room.pendingSeatInviteUserIds.delete(userId);

    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      this.broadcastRoomState(room);
      return { ok: false, error: 'Trận đấu đã bắt đầu.' };
    }

    const host = Array.from(room.players.values()).find((p) => p.isHost);

    if (!accept) {
      if (host?.socketId && this.io) {
        this.io.to(host.socketId).emit('room:seat_notice', {
          message: `${player.displayName} đã từ chối lời mời lên ghế chơi.`,
        });
      }
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (getPlayingSeatCount(room) >= room.settings.maxPlayers) {
      this.broadcastRoomState(room);
      return { ok: false, error: 'Phòng đã đủ ghế trước khi bạn xác nhận.' };
    }

    player.isSpectator = false;
    player.isAlive = true;
    player.seatNumber = findNextAvailableSeat(room, userId);
    room.pendingSeatRequestUserIds.delete(userId);
    room.systemAnnouncements.push(`🪑 ${player.displayName} đã đồng ý lên ghế người chơi!`);

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true };
  }

  public requestSeatFromSpectator(
    roomId: string,
    userId: string,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Chỉ có thể xin lên ghế chơi khi không đang trong trận.' };
    }

    const player = room.players.get(userId);
    if (!player || !player.isSpectator || player.isSpectatorModerator) {
      return { ok: false, error: 'Chỉ khán giả mới có thể xin lên ghế chơi.' };
    }
    if (getPlayingSeatCount(room) >= room.settings.maxPlayers) {
      return { ok: false, error: 'Hiện phòng đã đủ ghế người chơi.' };
    }

    room.pendingSeatRequestUserIds.add(userId);
    this.broadcastRoomState(room);
    return { ok: true };
  }

  public respondSeatRequest(
    roomId: string,
    actorUserId: string,
    targetUserId: string,
    accept: boolean,
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Phòng không tồn tại.' };

    const actor = room.players.get(actorUserId);
    if (!actor || !actor.isHost) {
      return { ok: false, error: 'Chỉ Chủ phòng mới có quyền duyệt yêu cầu lên ghế.' };
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'Chỉ xử lý được khi không đang trong trận.' };
    }

    const target = room.players.get(targetUserId);
    if (!target || !target.isSpectator) {
      room.pendingSeatRequestUserIds.delete(targetUserId);
      this.broadcastRoomState(room);
      return { ok: false, error: 'Khán giả này không còn trong danh sách chờ.' };
    }

    room.pendingSeatRequestUserIds.delete(targetUserId);

    if (!accept) {
      if (target.socketId && this.io) {
        this.io.to(target.socketId).emit('room:seat_notice', {
          message: 'Chủ phòng đã từ chối yêu cầu lên ghế chơi của bạn.',
        });
      }
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (getPlayingSeatCount(room) >= room.settings.maxPlayers) {
      this.broadcastRoomState(room);
      return { ok: false, error: 'Phòng đã đủ người chơi.' };
    }

    target.isSpectator = false;
    target.isAlive = true;
    target.seatNumber = findNextAvailableSeat(room, targetUserId);
    room.pendingSeatInviteUserIds.delete(targetUserId);
    room.systemAnnouncements.push(`🪑 ${target.displayName} đã được Chủ phòng đồng ý lên ghế chơi!`);

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true };
  }

  public handleSocketDisconnect(socketId: string): void {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.isBot || player.socketId !== socketId) continue;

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

        // Ở phòng chờ giữ chỗ 15 giây, đang trong trận giữ chỗ 30 giây
        const timeoutMs =
          room.phase === 'LOBBY' ? LOBBY_DISCONNECT_TIMEOUT_MS : MATCH_DISCONNECT_TIMEOUT_MS;
        const timeoutSec = Math.round(timeoutMs / 1000);
        player.disconnectTimer = setTimeout(() => {
          if (!player.isConnected) {
            room.systemAnnouncements.push(
              `🔌 ${player.displayName} mất kết nối quá ${timeoutSec} giây và đã bị đưa ra khỏi phòng.`,
            );
            this.removeUserFromAllRooms(player.userId);
          }
        }, timeoutMs);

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
    if (patch.maxSpectators !== undefined) {
      // Cho phép giảm maxSpectators thấp hơn số khán giả hiện tại (không kick người đang xem, chỉ chặn người mới)
      room.settings.maxSpectators = clampNumber(
        patch.maxSpectators,
        0,
        10,
        room.settings.maxSpectators,
      );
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
          ...(room.isSandbox ? { hostMode: 'MANUAL_MODERATOR' as const } : {}),
        };
        const validation = validateAndNormalizeRoomSettings(merged);
        if (!validation.ok || !validation.normalizedSettings) {
          return { ok: false, error: validation.error ?? 'Cấu hình cập nhật không hợp lệ.' };
        }

        const wantSpectator = validation.normalizedSettings.hostMode === 'MANUAL_MODERATOR';
        const hostAddsPlayingSeat = actor.isSpectatorModerator && !wantSpectator ? 1 : 0;
        const requiredSeats = getPlayingSeatCount(room) + hostAddsPlayingSeat;

        if (!room.isSandbox && validation.normalizedSettings.maxPlayers < requiredSeats) {
          return {
            ok: false,
            error: `Số người chơi (${validation.normalizedSettings.maxPlayers}) không đủ chỗ (cần ít nhất ${requiredSeats} ghế).`,
          };
        }

        room.settings = validation.normalizedSettings;

        if (room.isSandbox) {
          this.syncSandboxBots(room);
        }

        if (room.phase === 'LOBBY') {
          actor.isSpectatorModerator = wantSpectator;
          actor.isSpectator = false;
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
    room.actionLocked = false;
    room.startedAt = null;
    room.pendingWolfVictimId = null;
    room.pendingNightVictimIds = null;
    room.wolfVotes = {};
    room.wolfDoubleKillTonight = false;
    room.villagerSkillsDisabled = false;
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
    room.recentDeathUserIds = [];
    room.sandboxViewingNpcId = null;
    room.gameOverSummary = null;
    room.systemAnnouncements = [
      room.isSandbox
        ? '🧪 Phòng Ảo Sandbox đã sẵn sàng cho ván mới.'
        : 'Phòng đã sẵn sàng cho ván đấu mới.',
    ];

    const wantModSpectator = room.settings.hostMode === 'MANUAL_MODERATOR';
    const existingSeatedOrMod: InternalPlayerState[] = [];
    const waitingSpectators: InternalPlayerState[] = [];

    for (const player of room.players.values()) {
      if (player.isSpectator && !player.isHost) {
        waitingSpectators.push(player);
      } else {
        existingSeatedOrMod.push(player);
      }
    }

    let seatCounter = 1;

    const resetPlayerRuntimeFields = (player: InternalPlayerState) => {
      player.roleId = null;
      player.originalRoleId = null;
      player.effectiveFaction = null;
      player.nightChatGroup = null;
      player.votedForUserId = null;
      player.seerHistory = [];
      player.deathInfo = null;
      player.privateNotices = [];
      player.nightActionDone = false;
      player.nightSelectedTargets = [];
      player.nightActionMode = null;
      player.loneWolfHuntTargetId = null;
      player.nightWitchHeal = false;
      player.nightWitchHealTargetId = null;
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
    };

    for (const player of existingSeatedOrMod) {
      player.isSpectator = false;
      player.isSpectatorModerator = room.isSandbox
        ? player.isHost
        : player.isHost
          ? wantModSpectator
          : false;
      player.isAlive = !player.isSpectatorModerator;
      if (player.isSpectatorModerator) {
        player.seatNumber = 0;
      } else {
        player.seatNumber = seatCounter++;
      }
      resetPlayerRuntimeFields(player);
    }

    if (room.isSandbox) {
      this.syncSandboxBots(room);
    }

    // Giữ nguyên khán giả ở vị trí khán giả (không tự động đẩy lên ghế; chỉ lên khi được mời & đồng ý)
    for (const spec of waitingSpectators) {
      resetPlayerRuntimeFields(spec);
      spec.isSpectatorModerator = false;
      spec.isSpectator = true;
      spec.isAlive = false;
      spec.seatNumber = 0;
    }

    this.broadcastRoomState(room);
    this.broadcastLobbyUpdate();
    return { ok: true, room };
  }

  private promoteNextHost(room: InternalRoomState): void {
    const rank = (p: InternalPlayerState) => (p.isSpectatorModerator ? 1 : 0);
    const remaining = Array.from(room.players.values())
      .filter((p) => !p.isSpectator && !p.isBot)
      .sort((a, b) => {
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        return a.seatNumber - b.seatNumber;
      });
    const nextHost = remaining[0];
    if (!nextHost) return;
    nextHost.isHost = true;
    if (room.phase === 'LOBBY' && room.settings.hostMode === 'MANUAL_MODERATOR') {
      nextHost.isSpectator = false;
      nextHost.isSpectatorModerator = true;
      nextHost.isAlive = false;
      nextHost.seatNumber = 0;
    }
    room.pendingSeatInviteUserIds.delete(nextHost.userId);
    room.pendingSeatRequestUserIds.delete(nextHost.userId);
    room.systemAnnouncements.push(`${nextHost.displayName} đã trở thành Chủ phòng mới.`);
  }

  private dissolveRoomAndNotify(room: InternalRoomState, reason: string): void {
    for (const p of room.players.values()) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      if (p.micTimer) clearTimeout(p.micTimer);
      if (this.userToRoom.get(p.userId) === room.roomId) {
        this.userToRoom.delete(p.userId);
      }
      if (p.socketId && this.io) {
        this.io.to(p.socketId).emit('room:kicked_to_lobby', { reason });
        const sock = this.io.sockets?.sockets?.get(p.socketId);
        if (sock) {
          void sock.leave(`room:${room.roomId}`);
          void sock.join('lobby');
          delete sock.data.roomId;
        }
      }
    }
    room.players.clear();
    this.destroyRoom(room);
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
