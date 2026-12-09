import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/index';
import { roomManager } from '../rooms/roomManager';
import { isDayPhase, isNightPhase } from '../rooms/roomSerializer';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

export type MicForceOffReason = 'timeout' | 'phase_locked' | 'mod_muted' | 'dead';

export class VoiceController {
  private io: Server<ClientToServerEvents, ServerToClientEvents> | null = null;

  public bindIO(io: Server<ClientToServerEvents, ServerToClientEvents>): void {
    this.io = io;
  }

  public canPlayerUseVoice(
    room: InternalRoomState,
    player: InternalPlayerState,
  ): { allowed: true } | { allowed: false; reason: string; forceReason: MicForceOffReason } {
    if (!player.isConnected) {
      return { allowed: false, reason: 'Mất kết nối.', forceReason: 'phase_locked' };
    }

    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
      return { allowed: true };
    }

    if (!player.isAlive && !player.isSpectatorModerator) {
      return {
        allowed: false,
        reason: player.isSpectator
          ? 'Khán giả xem trận không thể bật mic, chỉ có thể chat ở kênh Người Chết.'
          : 'Người đã chết không thể bật mic, chỉ có thể chat ở kênh Người Chết.',
        forceReason: 'dead',
      };
    }

    if (isNightPhase(room.phase)) {
      if (player.isSpectatorModerator && room.settings.allowModNightVoice) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: 'Ban đêm tắt toàn bộ micro (chỉ dùng kênh chat text đặc biệt).',
        forceReason: 'phase_locked',
      };
    }

    if (isDayPhase(room.phase) && player.isSilencedToday && !player.isSpectatorModerator) {
      return {
        allowed: false,
        reason: 'Bạn đang bị khóa mõm trong ngày hôm nay.',
        forceReason: 'phase_locked',
      };
    }

    return { allowed: true };
  }

  public startMic(
    room: InternalRoomState,
    userId: string,
  ): { ok: true } | { ok: false; error: string } {
    const player = room.players.get(userId);
    if (!player) {
      return { ok: false, error: 'Người chơi không thuộc phòng này.' };
    }

    const permission = this.canPlayerUseVoice(room, player);
    if (!permission.allowed) {
      return { ok: false, error: permission.reason };
    }

    if (player.isMicOn && (room.settings.micUnlimited || (player.micEndsAt && player.micEndsAt > Date.now()))) {
      return { ok: true };
    }

    this.clearMicTimer(player);
    player.isMicOn = true;

    if (room.settings.micUnlimited) {
      player.micEndsAt = null;
    } else {
      const durationMs = room.settings.micDurationSec * 1000;
      player.micEndsAt = Date.now() + durationMs;
      player.micTimer = setTimeout(() => {
        this.forceOffMic(room, userId, 'timeout');
      }, durationMs);
    }

    roomManager.broadcastRoomState(room);
    return { ok: true };
  }

  public stopMic(room: InternalRoomState, userId: string): void {
    const player = room.players.get(userId);
    if (!player || !player.isMicOn) return;

    this.clearMicTimer(player);
    player.isMicOn = false;
    player.micEndsAt = null;
    roomManager.broadcastRoomState(room);
  }

  public forceOffMic(
    room: InternalRoomState,
    userId: string,
    reason: MicForceOffReason,
  ): void {
    const player = room.players.get(userId);
    if (!player) return;

    const wasOn = player.isMicOn;
    this.clearMicTimer(player);
    player.isMicOn = false;
    player.micEndsAt = null;

    if (wasOn && player.socketId && player.isConnected && this.io) {
      this.io.to(player.socketId).emit('voice:mic_force_off', { userId, reason });
    }

    if (wasOn) {
      roomManager.broadcastRoomState(room);
    }
  }

  public enforcePhaseVoiceRules(room: InternalRoomState): void {
    let changed = false;
    for (const player of room.players.values()) {
      if (!player.isMicOn) continue;
      const permission = this.canPlayerUseVoice(room, player);
      if (!permission.allowed) {
        this.clearMicTimer(player);
        player.isMicOn = false;
        player.micEndsAt = null;
        changed = true;
        if (player.socketId && player.isConnected && this.io) {
          this.io.to(player.socketId).emit('voice:mic_force_off', {
            userId: player.userId,
            reason: permission.forceReason,
          });
        }
      }
    }
    if (changed) {
      roomManager.broadcastRoomState(room);
    }
  }

  public rescheduleActiveMicsOnDurationChange(room: InternalRoomState): void {
    const now = Date.now();
    const durationMs = room.settings.micDurationSec * 1000;
    const maxEnd = now + durationMs;

    for (const player of room.players.values()) {
      if (!player.isMicOn) continue;

      if (room.settings.micUnlimited) {
        this.clearMicTimer(player);
        player.micEndsAt = null;
        continue;
      }

      const targetEnd = player.micEndsAt === null ? maxEnd : Math.min(player.micEndsAt, maxEnd);
      const remainingMs = targetEnd - now;

      if (remainingMs <= 0) {
        this.forceOffMic(room, player.userId, 'timeout');
        continue;
      }

      this.clearMicTimer(player);
      player.micEndsAt = targetEnd;
      player.micTimer = setTimeout(() => {
        this.forceOffMic(room, player.userId, 'timeout');
      }, remainingMs);
    }
  }

  public relaySignal(params: {
    room: InternalRoomState;
    fromUserId: string;
    toUserId: string;
    signalType: 'offer' | 'answer' | 'ice';
    data: unknown;
  }): void {
    if (!this.io) return;
    const { room, fromUserId, toUserId, signalType, data } = params;
    const fromPlayer = room.players.get(fromUserId);
    const toPlayer = room.players.get(toUserId);

    if (!fromPlayer || !toPlayer) return;
    if (!toPlayer.socketId || !toPlayer.isConnected) return;

    this.io.to(toPlayer.socketId).emit('voice:signal', {
      fromUserId,
      signalType,
      data,
    });
  }

  private clearMicTimer(player: InternalPlayerState): void {
    if (player.micTimer) {
      clearTimeout(player.micTimer);
      player.micTimer = null;
    }
  }
}

export const voiceController = new VoiceController();
