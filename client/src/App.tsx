import { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  clearSessionIds,
  getSavedActiveRoomId,
  getSavedSessionToken,
  restoreSession,
  setSavedActiveRoomId,
} from './services/api';
import {
  connectAppSocket,
  disconnectAppSocket,
  getAppSocket,
} from './services/socket';

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(getSavedSessionToken()),
  );
  const [reconnecting, setReconnecting] = useState(false);
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [roomState, setRoomState] = useState<SanitizedRoomState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  const socket = getAppSocket();
  const activeRoomIdRef = useRef<string | null>(getSavedActiveRoomId());

  useEffect(() => {
    if (roomState?.roomId) {
      activeRoomIdRef.current = roomState.roomId;
      setSavedActiveRoomId(roomState.roomId);
    }
  }, [roomState?.roomId]);

  // Khôi phục phiên đăng nhập khi người chơi reload / F5 trình duyệt
  useEffect(() => {
    if (!getSavedSessionToken()) return;
    let active = true;
    restoreSession()
      .then((res) => {
        if (!active || !res) return;
        const roomToRejoin = res.activeRoomId ?? getSavedActiveRoomId();
        activeRoomIdRef.current = roomToRejoin;
        setSavedActiveRoomId(roomToRejoin);
        setUser(res.user);
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

    const handleConnectOrReconnect = () => {
      setReconnecting(false);
      const roomToRejoin = activeRoomIdRef.current;
      if (roomToRejoin) {
        appSocket.emit('room:join', { userId: user.id, roomId: roomToRejoin }, (res) => {
          if (res.ok && res.data) {
            setRoomState(res.data);
            setSavedActiveRoomId(res.data.roomId);
          } else {
            activeRoomIdRef.current = null;
            setSavedActiveRoomId(null);
            setRoomState(null);
            subscribeLobby();
          }
        });
        return;
      }
      subscribeLobby();
    };

    const onDisconnect = () => {
      setReconnecting(true);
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
      activeRoomIdRef.current = null;
      setSavedActiveRoomId(null);
      setRoomState(null);
      setChatMessages([]);
      setLobbyError(payload.reason);
      subscribeLobby();
    };

    appSocket.on('connect', handleConnectOrReconnect);
    appSocket.on('disconnect', onDisconnect);
    appSocket.on('lobby:rooms_updated', onRoomsUpdated);
    appSocket.on('room:state', onRoomState);
    appSocket.on('chat:history', onChatHistory);
    appSocket.on('chat:message', onChatMessage);
    appSocket.on('room:kicked_to_lobby', onKicked);

    if (appSocket.connected) {
      handleConnectOrReconnect();
    }

    return () => {
      appSocket.off('connect', handleConnectOrReconnect);
      appSocket.off('disconnect', onDisconnect);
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
        activeRoomIdRef.current = res.data.roomId;
        setSavedActiveRoomId(res.data.roomId);
        setRoomState(res.data);
      });
    },
    [socket, user],
  );

  const handleCreateRoom = useCallback(
    (settings: RoomSettings, isSandbox?: boolean) => {
      if (!user) return;
      setCreatingRoom(true);
      setLobbyError(null);
      socket.emit(
        'room:create',
        { userId: user.id, settings, ...(isSandbox ? { isSandbox: true } : {}) },
        (res) => {
          setCreatingRoom(false);
          if (!res.ok || !res.data) {
            setLobbyError(res.error ?? 'Không thể tạo phòng.');
            return;
          }
          // Tự động join để nhận SanitizedRoomState + chat history
          handleJoinRoom(res.data.roomId);
        },
      );
    },
    [handleJoinRoom, socket, user],
  );

  const handleLeaveRoom = useCallback(() => {
    if (!user || !roomState) return;
    activeRoomIdRef.current = null;
    setSavedActiveRoomId(null);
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
    activeRoomIdRef.current = null;
    disconnectAppSocket();
    clearSessionIds();
    setReconnecting(false);
    setRoomState(null);
    setChatMessages([]);
    setUser(null);
  }, [roomState, socket, user]);

  if (restoringSession) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
        🔄 Đang khôi phục phiên chơi...
      </div>
    );
  }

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
        reconnecting={reconnecting}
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
        onSandboxSetPerspective={(npcUserId) => {
          setRoomError(null);
          socket.emit(
            'sandbox:set_perspective',
            { roomId: roomState.roomId, npcUserId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể chuyển góc nhìn NPC.');
            },
          );
        }}
        onSandboxQuickVote={(targetUserId) => {
          setRoomError(null);
          socket.emit(
            'sandbox:quick_vote',
            { roomId: roomState.roomId, targetUserId },
            (res) => {
              if (!res.ok) setRoomError(res.error ?? 'Không thể vote nhanh Sandbox.');
            },
          );
        }}
        onSandboxResetMatch={() => {
          setRoomError(null);
          socket.emit('sandbox:reset_match', { roomId: roomState.roomId }, (res) => {
            if (!res.ok) setRoomError(res.error ?? 'Không thể tạo ván Sandbox mới.');
          });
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
