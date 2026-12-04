import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  SanitizedRoomState,
  ServerToClientEvents,
} from '@shared/index';

export type TypedAppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  audioEl: HTMLAudioElement;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  ...(import.meta.env.VITE_TURN_URL
    ? [
        {
          urls: import.meta.env.VITE_TURN_URL as string,
          ...(import.meta.env.VITE_TURN_USERNAME
            ? { username: import.meta.env.VITE_TURN_USERNAME as string }
            : {}),
          ...(import.meta.env.VITE_TURN_CREDENTIAL
            ? { credential: import.meta.env.VITE_TURN_CREDENTIAL as string }
            : {}),
        },
      ]
    : []),
];

export function useWebRTCVoice(params: {
  socket: TypedAppSocket | null;
  roomState: SanitizedRoomState | null;
}) {
  const { socket, roomState } = params;
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isDeafened, setIsDeafened] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const roomIdRef = useRef<string | null>(null);
  const myUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    roomIdRef.current = roomState?.roomId ?? null;
    myUserIdRef.current = roomState?.myUserId ?? null;
  }, [roomState?.roomId, roomState?.myUserId]);

  const myPlayer = roomState?.players.find((p) => p.userId === roomState.myUserId) ?? null;
  const isMicOn = Boolean(myPlayer?.isMicOn);
  const micEndsAt = myPlayer?.micEndsAt ?? null;
  const micRemainingSec =
    isMicOn && micEndsAt ? Math.max(0, Math.ceil((micEndsAt - nowMs) / 1000)) : 0;

  const setLocalTrackEnabled = useCallback((enabled: boolean) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    for (const track of stream.getAudioTracks()) {
      track.enabled = enabled;
    }
  }, []);

  const ensureLocalStream = useCallback(async (): Promise<MediaStream | null> => {
    if (localStreamRef.current) return localStreamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Trình duyệt không hỗ trợ truy cập micro.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      // Mặc định khóa track cho tới khi Server xác nhận bật mic
      for (const track of stream.getAudioTracks()) {
        track.enabled = false;
      }
      localStreamRef.current = stream;
      setVoiceError(null);

      // Gắn audio track vào các peer connection đã tạo trước đó
      for (const entry of peersRef.current.values()) {
        const senders = entry.pc.getSenders();
        for (const track of stream.getAudioTracks()) {
          if (!senders.some((s) => s.track?.id === track.id)) {
            entry.pc.addTrack(track, stream);
          }
        }
      }
      return stream;
    } catch {
      setVoiceError('Không thể bật micro. Vui lòng cấp quyền micro trên trình duyệt.');
      return null;
    }
  }, []);

  const destroyPeer = useCallback((peerUserId: string) => {
    const entry = peersRef.current.get(peerUserId);
    if (!entry) return;
    entry.pc.close();
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
    peersRef.current.delete(peerUserId);
  }, []);

  const createPeerEntry = useCallback(
    (peerUserId: string): PeerEntry => {
      const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.muted = isDeafened;

      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        audioEl,
      };

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getAudioTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.onnegotiationneeded = async () => {
        const roomId = roomIdRef.current;
        if (!socket || !roomId) return;
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            socket.emit('voice:signal', {
              roomId,
              toUserId: peerUserId,
              signalType: 'offer',
              data: pc.localDescription,
            });
          }
        } catch (err) {
          console.error('[WebRTC] negotiation error:', err);
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.onicecandidate = (event) => {
        const roomId = roomIdRef.current;
        if (!socket || !roomId || !event.candidate) return;
        socket.emit('voice:signal', {
          roomId,
          toUserId: peerUserId,
          signalType: 'ice',
          data: event.candidate,
        });
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream && entry.audioEl.srcObject !== remoteStream) {
          entry.audioEl.srcObject = remoteStream;
          void entry.audioEl.play().catch(() => {
            // Autoplay có thể bị chặn cho tới khi người dùng tương tác
          });
        }
      };

      peersRef.current.set(peerUserId, entry);
      return entry;
    },
    [isDeafened, socket],
  );

  // Đồng bộ danh sách peer WebRTC với danh sách người chơi đang kết nối trong phòng
  useEffect(() => {
    if (!roomState || !socket) return;

    const activePeerIds = new Set(
      roomState.players
        .filter((p) => p.isConnected && p.userId !== roomState.myUserId)
        .map((p) => p.userId),
    );

    for (const existingId of peersRef.current.keys()) {
      if (!activePeerIds.has(existingId)) {
        destroyPeer(existingId);
      }
    }

    for (const peerId of activePeerIds) {
      if (!peersRef.current.has(peerId)) {
        const entry = createPeerEntry(peerId);
        // Chỉ bên có userId nhỏ hơn chủ động khởi tạo offer ban đầu
        if (roomState.myUserId < peerId) {
          entry.pc.addTransceiver('audio', { direction: 'sendrecv' });
        }
      }
    }
  }, [createPeerEntry, destroyPeer, roomState, socket]);

  // Lắng nghe signaling & lệnh ép tắt mic từ Server
  useEffect(() => {
    if (!socket) return;

    const onSignal = async (payload: {
      fromUserId: string;
      signalType: 'offer' | 'answer' | 'ice';
      data: unknown;
    }) => {
      const myUserId = myUserIdRef.current;
      if (!myUserId) return;

      const entry =
        peersRef.current.get(payload.fromUserId) ?? createPeerEntry(payload.fromUserId);
      const { pc } = entry;
      const polite = myUserId < payload.fromUserId;

      try {
        if (payload.signalType === 'offer' || payload.signalType === 'answer') {
          const desc = payload.data as RTCSessionDescriptionInit;
          const offerCollision =
            desc.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
          entry.ignoreOffer = !polite && offerCollision;
          if (entry.ignoreOffer) return;

          await pc.setRemoteDescription(desc);
          if (desc.type === 'offer') {
            await pc.setLocalDescription();
            const roomId = roomIdRef.current;
            if (roomId && pc.localDescription) {
              socket.emit('voice:signal', {
                roomId,
                toUserId: payload.fromUserId,
                signalType: 'answer',
                data: pc.localDescription,
              });
            }
          }
        } else if (payload.signalType === 'ice') {
          try {
            await pc.addIceCandidate(payload.data as RTCIceCandidateInit);
          } catch (err) {
            if (!entry.ignoreOffer) throw err;
          }
        }
      } catch (err) {
        console.error('[WebRTC] onSignal failed:', err);
      }
    };

    const onForceOff = (payload: {
      userId: string;
      reason: 'timeout' | 'phase_locked' | 'mod_muted' | 'dead';
    }) => {
      if (payload.userId !== myUserIdRef.current) return;
      setLocalTrackEnabled(false);
      if (payload.reason === 'timeout') {
        setVoiceError('Đã hết thời gian giữ mic của lượt này.');
      } else if (payload.reason === 'mod_muted') {
        setVoiceError('Quản trò đã tắt mic của bạn.');
      } else if (payload.reason === 'phase_locked') {
        setVoiceError('Ban đêm hệ thống tự động khóa mic.');
      }
    };

    socket.on('voice:signal', onSignal);
    socket.on('voice:mic_force_off', onForceOff);

    return () => {
      socket.off('voice:signal', onSignal);
      socket.off('voice:mic_force_off', onForceOff);
    };
  }, [createPeerEntry, setLocalTrackEnabled, socket]);

  // Đồng bộ track mic & đếm ngược thời gian còn lại
  useEffect(() => {
    setLocalTrackEnabled(isMicOn);
    if (!isMicOn || !micEndsAt) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (micEndsAt - now <= 0) {
        setLocalTrackEnabled(false);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isMicOn, micEndsAt, setLocalTrackEnabled]);

  // Cập nhật tắt/mở loa cho toàn bộ peer audio elements
  useEffect(() => {
    for (const entry of peersRef.current.values()) {
      entry.audioEl.muted = isDeafened;
    }
  }, [isDeafened]);

  // Cleanup khi unmount
  useEffect(() => {
    const peersMap = peersRef.current;
    return () => {
      for (const peerId of Array.from(peersMap.keys())) {
        destroyPeer(peerId);
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
        localStreamRef.current = null;
      }
    };
  }, [destroyPeer]);

  const toggleMic = useCallback(async () => {
    if (!socket || !roomState) return;
    setVoiceError(null);

    if (isMicOn) {
      setLocalTrackEnabled(false);
      socket.emit('voice:mic_stop', { roomId: roomState.roomId });
      return;
    }

    const stream = await ensureLocalStream();
    if (!stream) return;

    socket.emit('voice:mic_start', { roomId: roomState.roomId }, (res) => {
      if (!res.ok) {
        setLocalTrackEnabled(false);
        setVoiceError(res.error ?? 'Không thể bật mic lúc này.');
      } else {
        setLocalTrackEnabled(true);
      }
    });
  }, [ensureLocalStream, isMicOn, roomState, setLocalTrackEnabled, socket]);

  return {
    isMicOn,
    micRemainingSec,
    isDeafened,
    setIsDeafened,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    toggleMic,
  };
}
