import { useEffect, useRef, useState } from 'react';
import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  RoomSettings,
  SanitizedRoomState,
} from '@shared/index';
import { RoleDetailModal } from '../components/RoleDetailModal';
import { PhaseTransitionOverlay } from '../components/animations/PhaseTransitionOverlay';
import { SoundToggle } from '../components/animations/SoundToggle';
import { CommunicationPanel } from '../components/room/CommunicationPanel';
import { EditRoomModal } from '../components/room/EditRoomModal';
import { GameActionCenter } from '../components/room/GameActionCenter';
import { PlayerGrid } from '../components/room/PlayerGrid';
import { RoomHeader } from '../components/room/RoomHeader';
import { useWebRTCVoice, type TypedAppSocket } from '../hooks/useWebRTCVoice';
import { isDayPhaseClient } from '../utils/roleHelpers';

interface RoomPageProps {
  socket: TypedAppSocket;
  roomState: SanitizedRoomState;
  messages: ChatMessage[];
  roomError: string | null;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onKickPlayer: (targetUserId: string) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onForceMute: (targetUserId: string) => void;
  onNightAction: (payload: {
    targetUserIds: string[];
    actionMode?: string;
    witchAction?: 'heal' | 'poison' | 'both' | 'none';
    healVictim?: boolean;
    poisonTargetId?: string | null;
    chosenFaction?: 'VILLAGER' | 'WEREWOLF';
  }) => void;
  onDayAction: (targetUserId?: string) => void;
  onVote: (targetUserId: string | null) => void;
  onToggleSkipSpeaking: () => void;
  onModAdvancePhase: (targetPhase?: GamePhase) => void;
  onPlayAgain: () => void;
  onSendChat: (channel: ChatChannelType, content: string, targetUserId?: string) => void;
}

export function RoomPage({
  socket,
  roomState,
  messages,
  roomError,
  onStartGame,
  onLeaveRoom,
  onKickPlayer,
  onUpdateSettings,
  onForceMute,
  onNightAction,
  onDayAction,
  onVote,
  onToggleSkipSpeaking,
  onModAdvancePhase,
  onPlayAgain,
  onSendChat,
}: RoomPageProps) {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editModalState, setEditModalState] = useState<{
    open: boolean;
    tab: 'timers' | 'roles';
  }>({ open: false, tab: 'timers' });

  const voice = useWebRTCVoice({
    socket,
    roomState,
  });

  const currentSeatCount = roomState.players.filter(
    (p) => !p.isSpectatorModerator && !p.isSpectator,
  ).length;
  const isDay = isDayPhaseClient(roomState.phase);

  // Khi người chơi cần thao tác (hành động đêm / bỏ phiếu), đưa bảng thao tác lên trên
  // danh sách người chơi và cuộn tới đó — không phải lướt lên lướt xuống tìm nút.
  const needsAction =
    (Boolean(roomState.nightPrompt) && !roomState.nightPrompt?.alreadySubmitted) ||
    (roomState.phase === 'DAY_VOTING' &&
      roomState.myIsAlive &&
      !roomState.myIsModerator &&
      !roomState.myIsSpectator);
  const mainColumnRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!needsAction) return;
    mainColumnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [needsAction, roomState.phase]);

  const playerGrid = (
    <PlayerGrid roomState={roomState} onForceMute={onForceMute} onKickPlayer={onKickPlayer} />
  );

  return (
    <div
      className={`min-h-screen px-4 py-5 transition-colors duration-500 sm:px-6 ${
        isDay
          ? 'bg-gradient-to-b from-amber-50/70 via-white to-slate-100 text-slate-900'
          : 'text-slate-100'
      }`}
    >
      <div className="mx-auto max-w-7xl space-y-4">
        <RoomHeader
          roomState={roomState}
          onStartGame={onStartGame}
          onLeaveRoom={onLeaveRoom}
          onOpenRoleModal={() => setRoleModalOpen(true)}
          onOpenSettingsModal={(tab) => setEditModalState({ open: true, tab })}
        />

        {roomError && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              isDay
                ? 'border-red-300 bg-red-50 text-red-700'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            {roomError}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          <div ref={mainColumnRef} className="scroll-mt-4 space-y-4 lg:col-span-8">
            {!needsAction && playerGrid}
            <GameActionCenter
              roomState={roomState}
              onNightAction={onNightAction}
              onDayAction={onDayAction}
              onVote={onVote}
              onToggleSkipSpeaking={onToggleSkipSpeaking}
              onModAdvancePhase={onModAdvancePhase}
              onPlayAgain={onPlayAgain}
              onOpenEditRoles={() => setEditModalState({ open: true, tab: 'roles' })}
              onLeaveRoom={onLeaveRoom}
            />
            {needsAction && playerGrid}
          </div>

          <div className="lg:col-span-4">
            <CommunicationPanel
              roomState={roomState}
              messages={messages}
              onSendChat={onSendChat}
              isMicOn={voice.isMicOn}
              isMicUnlimited={voice.isMicUnlimited}
              micRemainingSec={voice.micRemainingSec}
              isDeafened={voice.isDeafened}
              hasTurn={voice.hasTurn}
              hasFailedPeer={voice.hasFailedPeer}
              onToggleDeafen={() => {
                voice.resumeRemotePlayback();
                voice.setIsDeafened((v) => !v);
              }}
              onToggleMic={() => void voice.toggleMic()}
              voiceError={voice.voiceError}
            />
          </div>
        </div>
      </div>

      {/* Hiệu ứng chuyển pha: phát bài, trời tối, trời sáng, người chết, thảo luận/bỏ phiếu */}
      <PhaseTransitionOverlay roomState={roomState} />
      <SoundToggle />

      <RoleDetailModal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={`Bộ Role: ${roomState.settings.roomName}`}
        roleCounts={roomState.settings.roleCounts}
        roleRules={roomState.settings.roleRules}
      />

      <EditRoomModal
        open={editModalState.open}
        onClose={() => setEditModalState((s) => ({ ...s, open: false }))}
        phase={roomState.phase}
        currentSettings={roomState.settings}
        currentSeatCount={currentSeatCount}
        initialTab={editModalState.tab}
        onSaveSettings={onUpdateSettings}
      />
    </div>
  );
}
