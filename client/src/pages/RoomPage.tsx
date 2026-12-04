import { useState } from 'react';
import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  SanitizedRoomState,
} from '@shared/index';
import { RoleDetailModal } from '../components/RoleDetailModal';
import { CommunicationPanel } from '../components/room/CommunicationPanel';
import { GameActionCenter } from '../components/room/GameActionCenter';
import { PlayerGrid } from '../components/room/PlayerGrid';
import { RoomHeader } from '../components/room/RoomHeader';
import { useWebRTCVoice, type TypedAppSocket } from '../hooks/useWebRTCVoice';

interface RoomPageProps {
  socket: TypedAppSocket;
  roomState: SanitizedRoomState;
  messages: ChatMessage[];
  roomError: string | null;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onUpdateMicDuration: (seconds: number) => void;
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
  onUpdateMicDuration,
  onForceMute,
  onNightAction,
  onDayAction,
  onVote,
  onModAdvancePhase,
  onPlayAgain,
  onSendChat,
}: RoomPageProps) {
  const [roleModalOpen, setRoleModalOpen] = useState(false);

  const voice = useWebRTCVoice({
    socket,
    roomState,
  });

  return (
    <div className="min-h-screen px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <RoomHeader
          roomState={roomState}
          onStartGame={onStartGame}
          onLeaveRoom={onLeaveRoom}
          onOpenRoleModal={() => setRoleModalOpen(true)}
          onUpdateMicDuration={onUpdateMicDuration}
        />

        {roomError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            {roomError}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <PlayerGrid roomState={roomState} onForceMute={onForceMute} />
            <GameActionCenter
              roomState={roomState}
              onNightAction={onNightAction}
              onDayAction={onDayAction}
              onVote={onVote}
              onModAdvancePhase={onModAdvancePhase}
              onPlayAgain={onPlayAgain}
              onLeaveRoom={onLeaveRoom}
            />
          </div>

          <div className="lg:col-span-4">
            <CommunicationPanel
              roomState={roomState}
              messages={messages}
              onSendChat={onSendChat}
              isMicOn={voice.isMicOn}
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

      <RoleDetailModal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={`Bộ Role: ${roomState.settings.roomName}`}
        roleCounts={roomState.settings.roleCounts}
        roleRules={roomState.settings.roleRules}
      />
    </div>
  );
}
