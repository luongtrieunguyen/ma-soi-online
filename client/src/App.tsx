import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  PublicRoomSummary,
  RoomSettings,
  SanitizedRoomState,
  UserProfile,
} from '@shared/index';
import { LobbyPage, type LobbyTab } from './pages/LobbyPage';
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

const TAB_ROUTES: Record<LobbyTab, string> = {
  rooms: '/',
  create: '/create',
  profile: '/account',
  admin: '/admin',
};

function sanitizeRedirectPath(raw: string | null): string {
  if (!raw) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) {
    return '/';
  }
  return raw;
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(getSavedSessionToken()),
  );
  const [reconnecting, setReconnecting] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [roomState, setRoomState] = useState<SanitizedRoomState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [seatNotice, setSeatNotice] = useState<string | null>(null);

  const socket = getAppSocket();
  const activeRoomIdRef = useRef<string | null>(getSavedActiveRoomId());
  const pathnameRef = useRef(location.pathname);
  const suppressAutoJoinRoomIdRef = useRef<string | null>(null);
  const seatNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    pathnameRef.current = location.pathname;
    if (!location.pathname.startsWith('/room/')) {
      suppressAutoJoinRoomIdRef.current = null;
    }
  }, [location.pathname]);

  useEffect(() => {
    if (roomState?.roomId) {
      activeRoomIdRef.current = roomState.roomId;
      setSavedActiveRoomId(roomState.roomId);
    }
  }, [roomState?.roomId]);

  const showSeatNotice = useCallback((message: string) => {
    setSeatNotice(message);
    if (seatNoticeTimerRef.current) {
      window.clearTimeout(seatNoticeTimerRef.current);
    }
    seatNoticeTimerRef.current = window.setTimeout(() => {
      setSeatNotice(null);
      seatNoticeTimerRef.current = null;
    }, 5000);
  }, []);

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
      setSocketConnected(true);
      const roomMatch = pathnameRef.current.match(/^\/room\/([^/]+)$/);
      const urlRoomId = roomMatch ? decodeURIComponent(roomMatch[1]).trim().toUpperCase() : null;
      const roomToRejoin = urlRoomId ?? activeRoomIdRef.current;
      if (roomToRejoin) {
        appSocket.emit('room:join', { userId: user.id, roomId: roomToRejoin }, (res) => {
          if (res.ok && res.data) {
            setRoomState(res.data);
            activeRoomIdRef.current = res.data.roomId;
            setSavedActiveRoomId(res.data.roomId);
            if (!urlRoomId) {
              navigate(`/room/${res.data.roomId}`, { replace: true });
            }
          } else {
            activeRoomIdRef.current = null;
            setSavedActiveRoomId(null);
            setRoomState(null);
            setLobbyError(res.error ?? 'Phòng không tồn tại hoặc đã giải tán.');
            if (urlRoomId) {
              navigate('/', { replace: true });
            }
            subscribeLobby();
          }
        });
        return;
      }
      subscribeLobby();
    };

    const onDisconnect = () => {
      setSocketConnected(false);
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
      const roomMatch = pathnameRef.current.match(/^\/room\/([^/]+)$/);
      const currentUrlRoom = roomMatch ? decodeURIComponent(roomMatch[1]).trim().toUpperCase() : null;
      suppressAutoJoinRoomIdRef.current = activeRoomIdRef.current ?? currentUrlRoom;
      activeRoomIdRef.current = null;
      setSavedActiveRoomId(null);
      navigate('/', { replace: true });
      setRoomState(null);
      setChatMessages([]);
      setSeatNotice(null);
      setLobbyError(payload.reason);
      subscribeLobby();
    };

    const onSeatNotice = (payload: { message: string }) => {
      showSeatNotice(payload.message);
    };

    appSocket.on('connect', handleConnectOrReconnect);
    appSocket.on('disconnect', onDisconnect);
    appSocket.on('lobby:rooms_updated', onRoomsUpdated);
    appSocket.on('room:state', onRoomState);
    appSocket.on('chat:history', onChatHistory);
    appSocket.on('chat:message', onChatMessage);
    appSocket.on('room:kicked_to_lobby', onKicked);
    appSocket.on('room:seat_notice', onSeatNotice);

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
      appSocket.off('room:seat_notice', onSeatNotice);
    };
  }, [navigate, showSeatNotice, user]);

  const handleJoinRoom = useCallback(
    (roomId: string, asSpectator?: boolean) => {
      if (!user) return;
      const normalizedId = roomId.trim().toUpperCase();
      suppressAutoJoinRoomIdRef.current = null;
      setLobbyError(null);
      setRoomError(null);
      socket.emit('room:join', { userId: user.id, roomId: normalizedId, asSpectator }, (res) => {
        if (!res.ok || !res.data) {
          activeRoomIdRef.current = null;
          setSavedActiveRoomId(null);
          setRoomState(null);
          setLobbyError(res.error ?? 'Không thể vào phòng.');
          if (pathnameRef.current.startsWith('/room/')) {
            navigate('/', { replace: true });
          }
          return;
        }
        activeRoomIdRef.current = res.data.roomId;
        setSavedActiveRoomId(res.data.roomId);
        setRoomState(res.data);
        navigate(`/room/${res.data.roomId}`);
      });
    },
    [navigate, socket, user],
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
    if (!user || !roomState) {
      navigate('/', { replace: true });
      return;
    }
    const leavingRoomId = roomState.roomId;
    suppressAutoJoinRoomIdRef.current = leavingRoomId;
    activeRoomIdRef.current = null;
    setSavedActiveRoomId(null);
    navigate('/', { replace: true });
    setRoomState(null);
    setChatMessages([]);
    setRoomError(null);
    setSeatNotice(null);
    socket.emit('room:leave', { userId: user.id, roomId: leavingRoomId }, () => {
      socket.emit('lobby:subscribe', (res) => {
        if (res?.ok && res.data) setRooms(res.data);
      });
    });
  }, [navigate, roomState, socket, user]);

  const handleLogout = useCallback(() => {
    if (user && roomState) {
      socket.emit('room:leave', { userId: user.id, roomId: roomState.roomId });
    }
    activeRoomIdRef.current = null;
    disconnectAppSocket();
    clearSessionIds();
    setSocketConnected(false);
    setReconnecting(false);
    setRoomState(null);
    setChatMessages([]);
    setSeatNotice(null);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate, roomState, socket, user]);

  const handleSelectTab = useCallback(
    (tab: LobbyTab) => {
      navigate(TAB_ROUTES[tab]);
    },
    [navigate],
  );

  if (restoringSession) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
        🔄 Đang khôi phục phiên chơi...
      </div>
    );
  }

  const redirectParam = sanitizeRedirectPath(searchParams.get('redirect'));

  if (!user) {
    const loginTarget =
      location.pathname === '/' || location.pathname === '/login'
        ? '/login'
        : `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;

    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginPage
              onLoggedIn={(loggedInUser) => {
                setUser(loggedInUser);
                navigate(redirectParam, { replace: true });
              }}
            />
          }
        />
        <Route path="*" element={<Navigate to={loginTarget} replace />} />
      </Routes>
    );
  }

  const renderLobby = (tab: LobbyTab) => (
    <LobbyPage
      user={user}
      rooms={rooms}
      activeTab={tab}
      onSelectTab={handleSelectTab}
      onJoinRoom={handleJoinRoom}
      onCreateRoom={handleCreateRoom}
      creatingRoom={creatingRoom}
      lobbyError={lobbyError}
      onUserUpdated={setUser}
      onLogout={handleLogout}
    />
  );

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <Navigate
            to={
              redirectParam !== '/'
                ? redirectParam
                : roomState
                  ? `/room/${roomState.roomId}`
                  : '/'
            }
            replace
          />
        }
      />
      <Route path="/" element={renderLobby('rooms')} />
      <Route path="/create" element={renderLobby('create')} />
      <Route path="/account" element={renderLobby('profile')} />
      <Route
        path="/admin"
        element={user.isAdmin ? renderLobby('admin') : <Navigate to="/" replace />}
      />
      <Route
        path="/room/:roomId"
        element={
          <RoomRouteView
            roomState={roomState}
            socketConnected={socketConnected}
            suppressAutoJoinRoomIdRef={suppressAutoJoinRoomIdRef}
            onJoinRoom={handleJoinRoom}
            renderRoom={(activeRoomState) => (
              <RoomPage
                socket={socket}
                roomState={activeRoomState}
                messages={chatMessages}
                roomError={roomError}
                seatNotice={seatNotice}
                reconnecting={reconnecting}
                onStartGame={() => {
                  setRoomError(null);
                  socket.emit('room:start', { roomId: activeRoomState.roomId }, (res) => {
                    if (!res.ok) setRoomError(res.error ?? 'Không thể bắt đầu game.');
                  });
                }}
                onLeaveRoom={handleLeaveRoom}
                onKickPlayer={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'room:kick',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể kick người chơi.');
                    },
                  );
                }}
                onMoveToSpectator={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'room:move_to_spectator',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể chuyển thành khán giả.');
                    },
                  );
                }}
                onInviteSpectatorToSeat={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'room:invite_spectator_to_seat',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể mời khán giả lên chơi.');
                    },
                  );
                }}
                onRespondSeatInvite={(accept) => {
                  setRoomError(null);
                  socket.emit(
                    'room:respond_seat_invite',
                    { roomId: activeRoomState.roomId, accept },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể phản hồi lời mời.');
                    },
                  );
                }}
                onRequestSeat={() => {
                  setRoomError(null);
                  socket.emit('room:request_seat', { roomId: activeRoomState.roomId }, (res) => {
                    if (!res.ok) setRoomError(res.error ?? 'Không thể gửi yêu cầu lên ghế.');
                  });
                }}
                onRespondSeatRequest={(targetUserId, accept) => {
                  setRoomError(null);
                  socket.emit(
                    'room:respond_seat_request',
                    { roomId: activeRoomState.roomId, targetUserId, accept },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể xử lý yêu cầu lên ghế.');
                    },
                  );
                }}
                onUpdateSettings={(patch) => {
                  setRoomError(null);
                  socket.emit(
                    'room:update_settings',
                    { roomId: activeRoomState.roomId, patch },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể cập nhật cài đặt.');
                    },
                  );
                }}
                onForceMute={(targetUserId) => {
                  socket.emit(
                    'mod:force_mute',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể tắt mic.');
                    },
                  );
                }}
                onNightAction={(payload) => {
                  setRoomError(null);
                  socket.emit(
                    'game:night_action',
                    { roomId: activeRoomState.roomId, ...payload },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Thao tác không hợp lệ.');
                    },
                  );
                }}
                onDayAction={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'game:day_action',
                    {
                      roomId: activeRoomState.roomId,
                      ...(targetUserId ? { targetUserId } : {}),
                    },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể dùng kỹ năng ban ngày.');
                    },
                  );
                }}
                onVote={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'game:vote',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể bỏ phiếu.');
                    },
                  );
                }}
                onToggleSkipSpeaking={() => {
                  setRoomError(null);
                  socket.emit(
                    'game:agree_skip_speaking',
                    { roomId: activeRoomState.roomId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể xác nhận bỏ phiếu sớm.');
                    },
                  );
                }}
                onModAdvancePhase={(targetPhase?: GamePhase) => {
                  setRoomError(null);
                  socket.emit(
                    'mod:advance_phase',
                    {
                      roomId: activeRoomState.roomId,
                      ...(targetPhase ? { targetPhase } : {}),
                    },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể chuyển pha.');
                    },
                  );
                }}
                onPlayAgain={() => {
                  setRoomError(null);
                  socket.emit('room:play_again', { roomId: activeRoomState.roomId }, (res) => {
                    if (!res.ok) setRoomError(res.error ?? 'Không thể tạo ván mới.');
                  });
                }}
                onSendChat={(channel: ChatChannelType, content: string, targetUserId?: string) => {
                  setRoomError(null);
                  socket.emit(
                    'chat:send',
                    {
                      roomId: activeRoomState.roomId,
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
                    { roomId: activeRoomState.roomId, npcUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể chuyển góc nhìn NPC.');
                    },
                  );
                }}
                onSandboxQuickVote={(targetUserId) => {
                  setRoomError(null);
                  socket.emit(
                    'sandbox:quick_vote',
                    { roomId: activeRoomState.roomId, targetUserId },
                    (res) => {
                      if (!res.ok) setRoomError(res.error ?? 'Không thể vote nhanh Sandbox.');
                    },
                  );
                }}
                onSandboxResetMatch={() => {
                  setRoomError(null);
                  socket.emit('sandbox:reset_match', { roomId: activeRoomState.roomId }, (res) => {
                    if (!res.ok) setRoomError(res.error ?? 'Không thể tạo ván Sandbox mới.');
                  });
                }}
              />
            )}
          />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

interface RoomRouteViewProps {
  roomState: SanitizedRoomState | null;
  socketConnected: boolean;
  suppressAutoJoinRoomIdRef: { current: string | null };
  onJoinRoom: (roomId: string) => void;
  renderRoom: (activeRoomState: SanitizedRoomState) => React.ReactNode;
}

function RoomRouteView({
  roomState,
  socketConnected,
  suppressAutoJoinRoomIdRef,
  onJoinRoom,
  renderRoom,
}: RoomRouteViewProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const normalizedId = (roomId ?? '').trim().toUpperCase();
  const requestedRoomRef = useRef<string | null>(null);

  useEffect(() => {
    if (!socketConnected || !normalizedId) return;
    if (suppressAutoJoinRoomIdRef.current === normalizedId) return;
    if (roomState?.roomId === normalizedId) {
      requestedRoomRef.current = null;
      return;
    }
    if (requestedRoomRef.current === normalizedId) return;
    requestedRoomRef.current = normalizedId;
    onJoinRoom(normalizedId);
  }, [normalizedId, onJoinRoom, roomState?.roomId, socketConnected, suppressAutoJoinRoomIdRef]);

  if (!roomState || roomState.roomId !== normalizedId) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
        🔄 Đang kết nối vào phòng #{normalizedId}...
      </div>
    );
  }

  return <>{renderRoom(roomState)}</>;
}

export default App;
