import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  SanitizedRoomState,
  ServerToClientEvents,
} from '@shared/index';
import { fetchIceServers } from '../services/api';

export type TypedAppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  audioEl: HTMLAudioElement;
}

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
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
  const [iceServers, setIceServers] = useState<RTCIceServer[]>(FALLBACK_ICE_SERVERS);
  const [hasTurn, setHasTurn] = useState<boolean>(Boolean(import.meta.env.VITE_TURN_URL));
  const [iceLoaded, setIceLoaded] = useState<boolean>(false);
  const [hasFailedPeer, setHasFailedPeer] = useState<boolean>(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const roomIdRef = useRef<string | null>(null);
  const myUserIdRef = useRef<string | null>(null);
  const isDeafenedRef = useRef<boolean>(false);
  const iceServersRef = useRef<RTCIceServer[]>(FALLBACK_ICE_SERVERS);

  useEffect(() => {
    roomIdRef.current = roomState?.roomId ?? null;
    myUserIdRef.current = roomState?.myUserId ?? null;
  }, [roomState?.roomId, roomState?.myUserId]);

  useEffect(() => {
    isDeafenedRef.current = isDeafened;
    for (const entry of peersRef.current.values()) {
      entry.audioEl.muted = isDeafened;
    }
  }, [isDeafened]);

  useEffect(() => {
    iceServersRef.current = iceServers;
  }, [iceServers]);

  // Tải danh sách STUN/TURN từ Server trước khi mở kết nối Peer
  useEffect(() => {
    let active = true;
    fetchIceServers()
      .then((res) => {
        if (!active) return;
        if (res.iceServers.length > 0) {
          setIceServers(res.iceServers);
        }
        setHasTurn(res.hasTurn);
      })
      .catch(() => {
        // Giữ fallback STUN nếu API lỗi
      })
      .finally(() => {
        if (active) setIceLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const myPlayer = roomState?.players.find((p) => p.userId === roomState.myUserId) ?? null;
  const isMicOn = Boolean(myPlayer?.isMicOn);
  const micEndsAt = myPlayer?.micEndsAt ?? null;
  const isMicUnlimited = Boolean(roomState?.settings.micUnlimited);
  const micRemainingSec =
    isMicOn && micEndsAt ? Math.max(0, Math.ceil((micEndsAt - nowMs) / 1000)) : 0;

  const setLocalTrackEnabled = useCallback((enabled: boolean) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    for (const track of stream.getAudioTracks()) {
      track.enabled = enabled;
    }
  }, []);

  const resumeRemotePlayback = useCallback(() => {
    for (const entry of peersRef.current.values()) {
      if (entry.audioEl.srcObject) {
        void entry.audioEl.play().catch(() => {
          // Chờ tương tác người dùng kế tiếp
        });
      }
    }
  }, []);

  const ensureLocalStream = useCallback(async (): Promise<MediaStream | null> => {
    if (localStreamRef.current) return localStreamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Trình duyệt không hỗ trợ micro (yêu cầu kết nối HTTPS).');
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
      for (const track of stream.getAudioTracks()) {
        track.enabled = false;
      }
      localStreamRef.current = stream;
      setVoiceError(null);

      // Gắn track vào audio sender sẵn có qua replaceTrack để tránh tạo trùng m-line
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        for (const entry of peersRef.current.values()) {
          const transceivers = entry.pc.getTransceivers();
          const audioTransceiver = transceivers.find(
            (t) =>
              t.receiver.track?.kind === 'audio' ||
              t.sender.track?.kind === 'audio',
          );
          if (audioTransceiver) {
            audioTransceiver.direction = 'sendrecv';
            await audioTransceiver.sender.replaceTrack(audioTrack);
          } else {
            entry.pc.addTrack(audioTrack, stream);
          }
        }
      }
      return stream;
    } catch {
      setVoiceError('Không thể bật micro. Kiểm tra quyền micro hoặc đảm bảo đang mở bằng HTTPS.');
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

  const refreshPeerFailureState = useCallback(() => {
    let anyFailed = false;
    for (const entry of peersRef.current.values()) {
      if (
        entry.pc.connectionState === 'failed' ||
        entry.pc.iceConnectionState === 'failed'
      ) {
        anyFailed = true;
        break;
      }
    }
    setHasFailedPeer(anyFailed);
  }, []);

  const createPeerEntry = useCallback(
    (peerUserId: string): PeerEntry => {
      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.muted = isDeafenedRef.current;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);

      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        pendingCandidates: [],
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

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') {
          pc.restartIce();
        }
        refreshPeerFailureState();
      };

      pc.onconnectionstatechange = () => {
        refreshPeerFailureState();
      };

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
        if (entry.audioEl.srcObject !== remoteStream) {
          entry.audioEl.srcObject = remoteStream;
          void entry.audioEl.play().catch(() => {
            // Sẽ phát lại khi người dùng bấm mic/loa
          });
        }
      };

      peersRef.current.set(peerUserId, entry);
      return entry;
    },
    [refreshPeerFailureState, socket],
  );

  // Đồng bộ danh sách peer WebRTC sau khi tải xong danh sách ICE servers
  useEffect(() => {
    if (!roomState || !socket || !iceLoaded) return;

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
        // Nếu chưa có local stream, chủ động mở 1 transceiver nhận/gửi ở phía initiator
        if (!localStreamRef.current && roomState.myUserId < peerId) {
          entry.pc.addTransceiver('audio', { direction: 'sendrecv' });
        }
      }
    }
  }, [createPeerEntry, destroyPeer, iceLoaded, roomState, socket]);

  // Lắng nghe signaling & lệnh ép tắt mic từ Server
  useEffect(() => {
    if (!socket) return;

    const flushCandidates = async (entry: PeerEntry) => {
      while (entry.pendingCandidates.length > 0) {
        const candidate = entry.pendingCandidates.shift()!;
        try {
          await entry.pc.addIceCandidate(candidate);
        } catch (err) {
          if (!entry.ignoreOffer) {
            console.warn('[WebRTC] addIceCandidate queued error:', err);
          }
        }
      }
    };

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
          await flushCandidates(entry);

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
          const candidate = payload.data as RTCIceCandidateInit;
          if (!pc.remoteDescription) {
            entry.pendingCandidates.push(candidate);
          } else {
            try {
              await pc.addIceCandidate(candidate);
            } catch (err) {
              if (!entry.ignoreOffer) throw err;
            }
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
    resumeRemotePlayback();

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
  }, [ensureLocalStream, isMicOn, resumeRemotePlayback, roomState, setLocalTrackEnabled, socket]);

  return {
    isMicOn,
    isMicUnlimited,
    micRemainingSec,
    isDeafened,
    setIsDeafened,
    hasTurn,
    hasFailedPeer,
    resumeRemotePlayback,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    toggleMic,
  };
}
