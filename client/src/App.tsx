import { useCallback, useEffect, useState } from 'react';
import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  PublicRoomSummary,
  RoomSettings,
  SanitizedRoomState,
  UserProfile,
} from '@shared/index';
import { LobbyPage } from './pages/LobbyPage';
import { LoginPage } from './pages/LoginPage';
import { RoomPage } from './pages/RoomPage';
import { clearSessionIds } from './services/api';
import {
  connectAppSocket,
  disconnectAppSocket,
  getAppSocket,
} from './services/socket';

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [roomState, setRoomState] = useState<SanitizedRoomState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  const socket = getAppSocket();

  useEffect(() => {
    if (!user) return;

    const appSocket = connectAppSocket();

    const subscribeLobby = () => {
      appSocket.emit('lobby:subscribe', (res) => {
        if (res?.ok && res.data) {
          setRooms(res.data);
        }
      });
    };

    const onRoomsUpdated = (updatedRooms: PublicRoomSummary[]) => {
      setRooms(updatedRooms);
    };

    const onRoomState = (nextState: SanitizedRoomState) => {
      setRoomState(nextState);
    };

    const onChatHistory = (history: ChatMessage[]) => {
      setChatMessages(history);
    };

    const onChatMessage = (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev, msg]);
    };

    const onKicked = (payload: { reason: string }) => {
      setRoomState(null);
      setChatMessages([]);
      setLobbyError(payload.reason);
      subscribeLobby();
    };

    appSocket.on('connect', subscribeLobby);
    appSocket.on('lobby:rooms_updated', onRoomsUpdated);
    appSocket.on('room:state', onRoomState);
    appSocket.on('chat:history', onChatHistory);
    appSocket.on('chat:message', onChatMessage);
    appSocket.on('room:kicked_to_lobby', onKicked);

    if (appSocket.connected) {
      subscribeLobby();
    }

    return () => {
      appSocket.off('connect', subscribeLobby);
      appSocket.off('lobby:rooms_updated', onRoomsUpdated);
      appSocket.off('room:state', onRoomState);
      appSocket.off('chat:history', onChatHistory);
      appSocket.off('chat:message', onChatMessage);
      appSocket.off('room:kicked_to_lobby', onKicked);
    };
  }, [user]);

  const handleJoinRoom = useCallback(
    (roomId: string) => {
      if (!user) return;
      setLobbyError(null);
      setRoomError(null);
      socket.emit('room:join', { userId: user.id, roomId }, (res) => {
        if (!res.ok || !res.data) {
          setLobbyError(res.error ?? 'Không thể vào phòng.');
          return;
        }
        setRoomState(res.data);
      });
    },
    [socket, user],
  );

  const handleCreateRoom = useCallback(
    (settings: RoomSettings) => {
      if (!user) return;
      setCreatingRoom(true);
      setLobbyError(null);
      socket.emit('room:create', { userId: user.id, settings }, (res) => {
        setCreatingRoom(false);
        if (!res.ok || !res.data) {
          setLobbyError(res.error ?? 'Không thể tạo phòng.');
          return;
        }
        // Tự động join để nhận SanitizedRoomState + chat history
        handleJoinRoom(res.data.roomId);
      });
    },
    [handleJoinRoom, socket, user],
  );

  const handleLeaveRoom = useCallback(() => {
    if (!user || !roomState) return;
    socket.emit('room:leave', { userId: user.id, roomId: roomState.roomId }, () => {
      setRoomState(null);
      setChatMessages([]);
      setRoomError(null);
      socket.emit('lobby:subscribe', (res) => {
        if (res?.ok && res.data) setRooms(res.data);
      });
    });
  }, [roomState, socket, user]);

  const handleLogout = useCallback(() => {
    if (user && roomState) {
      socket.emit('room:leave', { userId: user.id, roomId: roomState.roomId });
    }
    disconnectAppSocket();
    clearSessionIds();
    setRoomState(null);
    setChatMessages([]);
    setUser(null);
  }, [roomState, socket, user]);

  if (!user) {
    return <LoginPage onLoggedIn={setUser} />;
  }

  if (roomState) {
    return (
      <RoomPage
        socket={socket}
        roomState={roomState}
        messages={chatMessages}
        roomError={roomError}
        onStartGame={() => {
          setRoomError(null);
          socket.emit('room:start', { roomId: roomState.roomId }, (res) => {
            if (!res.ok) setRoomError(res.error ?? 'Không thể bắt đầu game.');
          });
        }}
        onLeaveRoom={handleLeaveRoom}
        onKickPlayer={(targetUserId) => {
          setRoomError(null);
          socket.emit(
            'room:kick',
            { roomId: roomState.roomId, targetUserId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể kick người chơi.');
            },
          );
        }}
        onUpdateSettings={(patch) => {
          setRoomError(null);
          socket.emit(
            'room:update_settings',
            { roomId: roomState.roomId, patch },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể cập nhật cài đặt.');
            },
          );
        }}
        onForceMute={(targetUserId) => {
          socket.emit(
            'mod:force_mute',
            { roomId: roomState.roomId, targetUserId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể tắt mic.');
            },
          );
        }}
        onNightAction={(payload) => {
          setRoomError(null);
          socket.emit(
            'game:night_action',
            { roomId: roomState.roomId, ...payload },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Thao tác không hợp lệ.');
            },
          );
        }}
        onDayAction={(targetUserId) => {
          setRoomError(null);
          socket.emit(
            'game:day_action',
            { roomId: roomState.roomId, ...(targetUserId ? { targetUserId } : {}) },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể dùng kỹ năng ban ngày.');
            },
          );
        }}
        onVote={(targetUserId) => {
          setRoomError(null);
          socket.emit(
            'game:vote',
            { roomId: roomState.roomId, targetUserId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể bỏ phiếu.');
            },
          );
        }}
        onToggleSkipSpeaking={() => {
          setRoomError(null);
          socket.emit(
            'game:agree_skip_speaking',
            { roomId: roomState.roomId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể xác nhận bỏ phiếu sớm.');
            },
          );
        }}
        onModAdvancePhase={(targetPhase?: GamePhase) => {
          setRoomError(null);
          socket.emit(
            'mod:advance_phase',
            { roomId: roomState.roomId, ...(targetPhase ? { targetPhase } : {}) },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể chuyển pha.');
            },
          );
        }}
        onPlayAgain={() => {
          setRoomError(null);
          socket.emit('room:play_again', { roomId: roomState.roomId }, (res) => {
            if (!res.ok) setRoomError(res.error ?? 'Không thể tạo ván mới.');
          });
        }}
        onSendChat={(channel: ChatChannelType, content: string, targetUserId?: string) => {
          setRoomError(null);
          socket.emit(
            'chat:send',
            {
              roomId: roomState.roomId,
              channel,
              content,
              ...(targetUserId ? { targetUserId } : {}),
            },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không gửi được tin nhắn.');
            },
          );
        }}
      />
    );
  }

  return (
    <LobbyPage
      user={user}
      rooms={rooms}
      onJoinRoom={handleJoinRoom}
      onCreateRoom={handleCreateRoom}
      creatingRoom={creatingRoom}
      lobbyError={lobbyError}
      onUserUpdated={setUser}
      onLogout={handleLogout}
    />
  );
}

export default App;
