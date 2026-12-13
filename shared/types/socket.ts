import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  PublicRoomSummary,
  RoomSettings,
  SanitizedRoomState,
} from './game';

export interface SocketResponse<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ClientToServerEvents {
  'lobby:subscribe': (cb?: (res: SocketResponse<PublicRoomSummary[]>) => void) => void;
  'room:create': (
    payload: { userId: string; settings: RoomSettings; isSandbox?: boolean },
    cb: (res: SocketResponse<{ roomId: string }>) => void,
  ) => void;
  'room:join': (
    payload: { userId: string; roomId: string; asSpectator?: boolean },
    cb: (res: SocketResponse<SanitizedRoomState>) => void,
  ) => void;
  'room:leave': (payload: { userId: string; roomId: string }, cb?: () => void) => void;
  'room:kick': (
    payload: { roomId: string; targetUserId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:move_to_spectator': (
    payload: { roomId: string; targetUserId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:invite_spectator_to_seat': (
    payload: { roomId: string; targetUserId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:respond_seat_invite': (
    payload: { roomId: string; accept: boolean },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:request_seat': (
    payload: { roomId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:respond_seat_request': (
    payload: { roomId: string; targetUserId: string; accept: boolean },
    cb: (res: SocketResponse) => void,
  ) => void;
  'room:start': (payload: { roomId: string }, cb: (res: SocketResponse) => void) => void;
  'room:play_again': (payload: { roomId: string }, cb: (res: SocketResponse) => void) => void;
  'room:update_settings': (
    payload: { roomId: string; patch: Partial<RoomSettings> },
    cb: (res: SocketResponse) => void,
  ) => void;
  'mod:advance_phase': (
    payload: { roomId: string; targetPhase?: GamePhase },
    cb: (res: SocketResponse) => void,
  ) => void;
  'mod:force_mute': (
    payload: { roomId: string; targetUserId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'game:night_action': (
    payload: {
      roomId: string;
      targetUserIds: string[];
      actionMode?: string;
      witchAction?: 'heal' | 'poison' | 'both' | 'none';
      healVictim?: boolean;
      healTargetId?: string | null;
      poisonTargetId?: string | null;
      chosenFaction?: 'VILLAGER' | 'WEREWOLF';
    },
    cb: (res: SocketResponse) => void,
  ) => void;
  'game:day_action': (
    payload: {
      roomId: string;
      targetUserId?: string;
    },
    cb: (res: SocketResponse) => void,
  ) => void;
  'game:vote': (
    payload: { roomId: string; targetUserId: string | null },
    cb: (res: SocketResponse) => void,
  ) => void;
  'game:agree_skip_speaking': (
    payload: { roomId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'chat:send': (
    payload: {
      roomId: string;
      channel: ChatChannelType;
      content: string;
      targetUserId?: string;
    },
    cb: (res: SocketResponse) => void,
  ) => void;
  'sandbox:set_perspective': (
    payload: { roomId: string; npcUserId: string | null },
    cb: (res: SocketResponse) => void,
  ) => void;
  'sandbox:quick_vote': (
    payload: { roomId: string; targetUserId: string | null },
    cb: (res: SocketResponse) => void,
  ) => void;
  'sandbox:reset_match': (
    payload: { roomId: string },
    cb: (res: SocketResponse) => void,
  ) => void;
  'voice:mic_start': (payload: { roomId: string }, cb: (res: SocketResponse) => void) => void;
  'voice:mic_stop': (payload: { roomId: string }, cb?: () => void) => void;
  'voice:signal': (payload: {
    roomId: string;
    toUserId: string;
    signalType: 'offer' | 'answer' | 'ice';
    data: unknown;
  }) => void;
}

export interface ServerToClientEvents {
  'lobby:rooms_updated': (rooms: PublicRoomSummary[]) => void;
  'room:state': (state: SanitizedRoomState) => void;
  'chat:history': (messages: ChatMessage[]) => void;
  'chat:message': (message: ChatMessage) => void;
  'voice:mic_force_off': (payload: { userId: string; reason: 'timeout' | 'phase_locked' | 'mod_muted' | 'dead' }) => void;
  'voice:signal': (payload: {
    fromUserId: string;
    signalType: 'offer' | 'answer' | 'ice';
    data: unknown;
  }) => void;
  'room:kicked_to_lobby': (payload: { reason: string }) => void;
  'room:seat_notice': (payload: { message: string }) => void;
}
