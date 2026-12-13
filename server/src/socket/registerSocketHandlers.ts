import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/index';
import { getVisibleChatHistoryForPlayer, handleSendChat } from '../chat/chatManager';
import { env } from '../config/env';
import { getDatabaseRepository } from '../db/index';
import { gameEngine } from '../engine/gameEngine';
import { roomManager } from '../rooms/roomManager';
import { serializeRoomForUser } from '../rooms/roomSerializer';
import type { InternalRoomState } from '../rooms/types';
import { voiceController } from '../voice/voiceController';

function resolveSandboxActorUserId(room: InternalRoomState, socketUserId: string): string {
  if (
    room.isSandbox &&
    room.sandboxViewingNpcId &&
    room.players.get(socketUserId)?.isHost &&
    env.isAdminUsername(socketUserId) &&
    room.players.has(room.sandboxViewingNpcId)
  ) {
    return room.sandboxViewingNpcId;
  }
  return socketUserId;
}

export interface AppSocketData {
  userId?: string;
  roomId?: string;
}

export type AppSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  AppSocketData
>;

export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  AppSocketData
>;

export function registerSocketHandlers(io: AppSocketServer): void {
  roomManager.bindIO(io);
  roomManager.setOnPlayerRemovedDuringMatch((room, removedUserId) => {
    gameEngine.handlePlayerRemovedMidMatch(room, removedUserId);
  });
  voiceController.bindIO(io);

  io.on('connection', (socket: AppSocket) => {
    console.log(`[Socket] Connected: ${socket.id}`);

    socket.on('lobby:subscribe', (cb) => {
      void socket.join('lobby');
      cb?.({ ok: true, data: roomManager.listPublicRooms() });
    });

    socket.on('room:create', async (payload, cb) => {
      try {
        const repo = getDatabaseRepository();
        const user = await repo.getUserById(payload.userId);
        if (!user) {
          cb({ ok: false, error: 'Tài khoản chưa tồn tại hoặc phiên đăng nhập đã hết hạn.' });
          return;
        }

        const wantSandbox = Boolean(payload.isSandbox);
        if (wantSandbox && !env.isAdminUsername(user.id)) {
          cb({ ok: false, error: 'Chỉ tài khoản Admin mới được tạo Phòng Ảo Sandbox.' });
          return;
        }

        const result = roomManager.createRoom(user, socket.id, payload.settings, {
          isSandbox: wantSandbox,
        });
        if (!result.ok) {
          cb({ ok: false, error: result.error });
          return;
        }

        socket.data.userId = user.id;
        socket.data.roomId = result.room.roomId;
        void socket.leave('lobby');
        void socket.join(`room:${result.room.roomId}`);

        cb({ ok: true, data: { roomId: result.room.roomId } });
      } catch (err) {
        console.error('[Socket] room:create error:', err);
        cb({ ok: false, error: 'Không thể tạo phòng.' });
      }
    });

    socket.on('room:join', async (payload, cb) => {
      try {
        const repo = getDatabaseRepository();
        const user = await repo.getUserById(payload.userId);
        if (!user) {
          cb({ ok: false, error: 'Không tìm thấy thông tin người chơi.' });
          return;
        }

        const result = roomManager.joinRoom(user, socket.id, payload.roomId, {
          asSpectator: Boolean(payload.asSpectator),
        });
        if (!result.ok) {
          cb({ ok: false, error: result.error });
          return;
        }

        socket.data.userId = user.id;
        socket.data.roomId = result.room.roomId;
        void socket.leave('lobby');
        void socket.join(`room:${result.room.roomId}`);

        const state = serializeRoomForUser(result.room, user.id);
        const history = getVisibleChatHistoryForPlayer(result.room, user.id);
        socket.emit('chat:history', history);
        cb({ ok: true, data: state });
      } catch (err) {
        console.error('[Socket] room:join error:', err);
        cb({ ok: false, error: 'Không thể tham gia phòng.' });
      }
    });

    socket.on('room:leave', (payload, cb) => {
      const userId = socket.data.userId ?? payload.userId;
      const roomId = socket.data.roomId ?? payload.roomId;
      if (userId && roomId) {
        roomManager.leaveRoom(userId, roomId);
        void socket.leave(`room:${roomId}`);
      }
      delete socket.data.roomId;
      void socket.join('lobby');
      cb?.();
    });

    socket.on('room:kick', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.kickPlayer(payload.roomId, userId, payload.targetUserId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:move_to_spectator', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.movePlayerToSpectator(
        payload.roomId,
        userId,
        payload.targetUserId,
      );
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:invite_spectator_to_seat', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.inviteSpectatorToSeat(
        payload.roomId,
        userId,
        payload.targetUserId,
      );
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:respond_seat_invite', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.respondSeatInvite(payload.roomId, userId, payload.accept);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:request_seat', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.requestSeatFromSpectator(payload.roomId, userId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:respond_seat_request', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.respondSeatRequest(
        payload.roomId,
        userId,
        payload.targetUserId,
        payload.accept,
      );
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:update_settings', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const result = roomManager.updateSettingsInRoom(payload.roomId, userId, payload.patch);
      if (result.ok) {
        gameEngine.applyLiveTimerPatch(result.room, payload.patch);
      }
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:play_again', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      gameEngine.clearRoomScratch(payload.roomId);
      const result = roomManager.resetRoomToLobby(payload.roomId, userId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('sandbox:set_perspective', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId || !env.isAdminUsername(userId)) {
        cb({ ok: false, error: 'Không có quyền Admin Sandbox.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room || !room.isSandbox) {
        cb({ ok: false, error: 'Phòng Ảo Sandbox không tồn tại.' });
        return;
      }
      const actor = room.players.get(userId);
      if (!actor || !actor.isHost) {
        cb({ ok: false, error: 'Chỉ Admin Chủ phòng mới được chuyển góc nhìn.' });
        return;
      }
      if (payload.npcUserId !== null) {
        const npc = room.players.get(payload.npcUserId);
        if (!npc || !npc.isBot) {
          cb({ ok: false, error: 'NPC không hợp lệ.' });
          return;
        }
      }
      room.sandboxViewingNpcId = payload.npcUserId;
      roomManager.broadcastRoomState(room);
      cb({ ok: true });
    });

    socket.on('sandbox:quick_vote', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId || !env.isAdminUsername(userId)) {
        cb({ ok: false, error: 'Không có quyền Admin Sandbox.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room || !room.isSandbox) {
        cb({ ok: false, error: 'Phòng Ảo Sandbox không tồn tại.' });
        return;
      }
      const result = gameEngine.sandboxQuickVote(room, userId, payload.targetUserId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('sandbox:reset_match', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId || !env.isAdminUsername(userId)) {
        cb({ ok: false, error: 'Không có quyền Admin Sandbox.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room || !room.isSandbox) {
        cb({ ok: false, error: 'Phòng Ảo Sandbox không tồn tại.' });
        return;
      }
      gameEngine.clearRoomScratch(room.roomId);
      const result = roomManager.resetRoomToLobby(room.roomId, userId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('room:start', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực người dùng.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const result = gameEngine.startGame(room, userId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('mod:advance_phase', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const result = gameEngine.advancePhaseManually(room, userId, payload.targetPhase);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('game:night_action', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const effectiveUserId = resolveSandboxActorUserId(room, userId);
      const result = gameEngine.submitNightAction(room, effectiveUserId, payload);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('game:day_action', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const effectiveUserId = resolveSandboxActorUserId(room, userId);
      const result = gameEngine.submitDayAction(room, effectiveUserId, payload.targetUserId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('game:vote', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const effectiveUserId = resolveSandboxActorUserId(room, userId);
      const result = gameEngine.submitDayVote(room, effectiveUserId, payload.targetUserId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('game:agree_skip_speaking', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const effectiveUserId = resolveSandboxActorUserId(room, userId);
      const result = gameEngine.toggleAgreeSkipSpeaking(room, effectiveUserId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('chat:send', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Bạn chưa đăng nhập phiên phòng.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }

      const effectiveUserId = resolveSandboxActorUserId(room, userId);
      const result = handleSendChat(io, {
        room,
        senderUserId: effectiveUserId,
        channel: payload.channel,
        content: payload.content,
        ...(payload.targetUserId ? { targetUserId: payload.targetUserId } : {}),
      });

      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('voice:mic_start', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const result = voiceController.startMic(room, userId);
      cb(result.ok ? { ok: true } : { ok: false, error: result.error });
    });

    socket.on('voice:mic_stop', (payload, cb) => {
      const userId = socket.data.userId;
      if (userId) {
        const room = roomManager.getRoom(payload.roomId);
        if (room) {
          voiceController.stopMic(room, userId);
        }
      }
      cb?.();
    });

    socket.on('voice:signal', (payload) => {
      const userId = socket.data.userId;
      if (!userId) return;
      const room = roomManager.getRoom(payload.roomId);
      if (!room) return;
      voiceController.relaySignal({
        room,
        fromUserId: userId,
        toUserId: payload.toUserId,
        signalType: payload.signalType,
        data: payload.data,
      });
    });

    socket.on('mod:force_mute', (payload, cb) => {
      const userId = socket.data.userId;
      if (!userId) {
        cb({ ok: false, error: 'Phiên socket chưa xác thực.' });
        return;
      }
      const room = roomManager.getRoom(payload.roomId);
      if (!room) {
        cb({ ok: false, error: 'Phòng không tồn tại.' });
        return;
      }
      const actor = room.players.get(userId);
      if (!actor || !actor.isHost) {
        cb({ ok: false, error: 'Chỉ Quản trò / Chủ phòng mới có quyền tắt mic người chơi.' });
        return;
      }
      voiceController.forceOffMic(room, payload.targetUserId, 'mod_muted');
      cb({ ok: true });
    });

    socket.on('disconnect', (reason) => {
      console.log(`[Socket] Disconnected: ${socket.id} (${reason})`);
      const roomId = socket.data.roomId;
      roomManager.handleSocketDisconnect(socket.id);
      if (roomId) {
        const room = roomManager.getRoom(roomId);
        if (room && room.phase === 'DAY_SPEAKING') {
          gameEngine.checkSkipSpeakingThreshold(room);
        }
      }
    });
  });
}
