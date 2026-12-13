import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import type {
  ChatChannelType,
  ChatMessage,
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../../shared/index';
import { getAllowedChatChannelsForPlayer, isNightPhase } from '../rooms/roomSerializer';
import type { InternalPlayerState, InternalRoomState } from '../rooms/types';

export interface SendChatInput {
  room: InternalRoomState;
  senderUserId: string;
  channel: ChatChannelType;
  content: string;
  targetUserId?: string;
}

export function canPlayerSeeMessage(
  room: InternalRoomState,
  viewer: InternalPlayerState,
  msg: ChatMessage,
): boolean {
  if (viewer.isSpectatorModerator) {
    return true; // Quản trò quan sát thấy mọi kênh chat để điều phối
  }

  switch (msg.channel) {
    case 'public':
      return true;
    case 'dead':
      return !viewer.isAlive;
    case 'werewolf': {
      const isWolf = viewer.effectiveFaction === 'WEREWOLF';
      const isPeekingGirl =
        viewer.roleId === 'little_girl' && viewer.isAlive && room.dayNumber >= 2;
      return isWolf || isPeekingGirl;
    }
    case 'night_group': {
      if (msg.nightGroup === 'lovers') {
        return Boolean(viewer.loverPartnerUserId);
      }
      return viewer.nightChatGroup === msg.nightGroup;
    }
    case 'dm_role':
    case 'dm_mod':
      return viewer.userId === msg.senderUserId || viewer.userId === msg.targetUserId;
    default:
      return false;
  }
}

export function getVisibleChatHistoryForPlayer(
  room: InternalRoomState,
  viewerUserId: string,
): ChatMessage[] {
  const viewer = room.players.get(viewerUserId);
  if (!viewer) return [];
  return room.chatMessages.filter((msg) => canPlayerSeeMessage(room, viewer, msg)).slice(-100);
}

export function handleSendChat(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  input: SendChatInput,
): { ok: true; message: ChatMessage } | { ok: false; error: string } {
  const { room, senderUserId, channel, targetUserId } = input;
  const content = input.content.trim();

  if (content.length === 0 || content.length > 500) {
    return { ok: false, error: 'Tin nhắn phải từ 1 đến 500 ký tự.' };
  }

  const sender = room.players.get(senderUserId);
  if (!sender) {
    return { ok: false, error: 'Bạn không thuộc phòng này.' };
  }

  const allowedChannels = getAllowedChatChannelsForPlayer(room, sender);
  if (
    !sender.isAlive &&
    !sender.isSpectatorModerator &&
    room.phase !== 'LOBBY' &&
    room.phase !== 'GAME_OVER' &&
    channel === 'public'
  ) {
    return {
      ok: false,
      error: 'Người đã chết chỉ có thể xem Chat Chung và chỉ chat được ở kênh Người Chết.',
    };
  }
  if (!allowedChannels.includes(channel)) {
    return { ok: false, error: 'Bạn không có quyền nhắn ở kênh này trong pha hiện tại.' };
  }

  if (sender.isSilencedToday && channel === 'public' && isNightPhase(room.phase) === false) {
    return { ok: false, error: 'Bạn đang bị khóa mõm trong ngày hôm nay.' };
  }

  let senderLabel = sender.displayName;
  let resolvedTargetId: string | undefined = targetUserId;
  let nightGroup: ChatMessage['nightGroup'];

  if (channel === 'werewolf') {
    if (!sender.isSpectatorModerator && sender.effectiveFaction !== 'WEREWOLF') {
      return { ok: false, error: 'Chỉ Ma Sói mới được nhắn trong kênh Sói.' };
    }
    if (sender.isSpectatorModerator) {
      senderLabel = 'Quản Trò';
    }
  } else if (channel === 'night_group') {
    if (sender.loverPartnerUserId) {
      nightGroup = 'lovers';
    } else if (sender.nightChatGroup) {
      nightGroup = sender.nightChatGroup;
    } else {
      return { ok: false, error: 'Bạn không thuộc nhóm chat đêm nào.' };
    }
  } else if (channel === 'dm_mod') {
    if (sender.isSpectatorModerator) {
      if (!targetUserId || !room.players.has(targetUserId)) {
        return { ok: false, error: 'Vui lòng chọn người chơi nhận tin nhắn 1vs1.' };
      }
      senderLabel = 'Quản Trò';
    } else {
      const mod = Array.from(room.players.values()).find((p) => p.isSpectatorModerator);
      if (!mod) {
        return { ok: false, error: 'Phòng này không có Quản trò đứng ngoài.' };
      }
      resolvedTargetId = mod.userId;
    }
  } else if (channel === 'dm_role') {
    // Ẩn danh tên thật của Quản Ngục khi chat với tù nhân
    if (sender.roleId === 'jailer' && sender.jailTargetUserId) {
      senderLabel = 'Quản Ngục';
      resolvedTargetId = sender.jailTargetUserId;
    } else if (sender.jailedByUserId) {
      resolvedTargetId = sender.jailedByUserId;
    } else if (sender.roleId === 'medium' && targetUserId) {
      const target = room.players.get(targetUserId);
      if (!target || target.isAlive || target.isSpectator || target.isSpectatorModerator) {
        return { ok: false, error: 'Thầy Đồng chỉ có thể chat 1vs1 với người chơi đã chết.' };
      }
      senderLabel = 'Thầy Đồng';
      resolvedTargetId = target.userId;
    } else if (!sender.isAlive && !sender.isSpectator) {
      const medium = Array.from(room.players.values()).find(
        (p) => p.isAlive && p.roleId === 'medium',
      );
      if (!medium) {
        return { ok: false, error: 'Không có vai trò đặc biệt nào đang kết nối 1vs1.' };
      }
      resolvedTargetId = medium.userId;
    } else {
      return { ok: false, error: 'Bạn chưa có đối tượng chat 1vs1 hợp lệ đêm nay.' };
    }
  }

  const message: ChatMessage = {
    id: crypto.randomUUID(),
    channel,
    senderUserId: sender.userId,
    senderLabel,
    content,
    createdAt: Date.now(),
    ...(sender.isSpectator && !sender.isSpectatorModerator ? { senderIsSpectator: true } : {}),
    ...(resolvedTargetId ? { targetUserId: resolvedTargetId } : {}),
    ...(nightGroup ? { nightGroup } : {}),
  };

  room.chatMessages.push(message);
  if (room.chatMessages.length > 300) {
    room.chatMessages.splice(0, room.chatMessages.length - 300);
  }

  // Phát đúng cho các socket đủ quyền xem
  for (const player of room.players.values()) {
    if (!player.socketId || !player.isConnected) continue;
    if (canPlayerSeeMessage(room, player, message)) {
      io.to(player.socketId).emit('chat:message', message);
    }
  }

  return { ok: true, message };
}
