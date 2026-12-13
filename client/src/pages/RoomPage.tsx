import { useEffect, useRef, useState } from 'react';
import type {
  ChatChannelType,
  ChatMessage,
  GamePhase,
  RoomSettings,
  SanitizedRoomState,
} from '@shared/index';
import { RoleDetailModal } from '../components/roles/RoleDetailModal';
import { SandboxControlPanel } from '../components/admin/SandboxControlPanel';
import {
  PhaseTransitionOverlay,
} from '../components/animations/PhaseTransitionOverlay';
import { SoundToggle } from '../components/animations/SoundToggle';
import { CommunicationPanel } from '../components/room/CommunicationPanel';
import { EditRoomModal } from '../components/room/EditRoomModal';
import { GameActionCenter } from '../components/room/GameActionCenter';
import { PlayerGrid, type CardSelectionTone } from '../components/room/PlayerGrid';
import { RoomHeader } from '../components/room/RoomHeader';
import { useWebRTCVoice, type TypedAppSocket } from '../hooks/useWebRTCVoice';
import { isDayPhaseClient } from '../utils/roleHelpers';

interface RoomPageProps {
  socket: TypedAppSocket;
  roomState: SanitizedRoomState;
  messages: ChatMessage[];
  roomError: string | null;
  seatNotice?: string | null;
  reconnecting?: boolean;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onKickPlayer: (targetUserId: string) => void;
  onMoveToSpectator: (targetUserId: string) => void;
  onInviteSpectatorToSeat: (targetUserId: string) => void;
  onRespondSeatInvite: (accept: boolean) => void;
  onRequestSeat: () => void;
  onRespondSeatRequest: (targetUserId: string, accept: boolean) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onForceMute: (targetUserId: string) => void;
  onNightAction: (payload: {
    targetUserIds: string[];
    actionMode?: string;
    witchAction?: 'heal' | 'poison' | 'both' | 'none';
    healVictim?: boolean;
    healTargetId?: string | null;
    poisonTargetId?: string | null;
    chosenFaction?: 'VILLAGER' | 'WEREWOLF';
  }) => void;
  onDayAction: (targetUserId?: string) => void;
  onVote: (targetUserId: string | null) => void;
  onToggleSkipSpeaking: () => void;
  onModAdvancePhase: (targetPhase?: GamePhase) => void;
  onPlayAgain: () => void;
  onSendChat: (channel: ChatChannelType, content: string, targetUserId?: string) => void;
  onSandboxSetPerspective: (npcUserId: string | null) => void;
  onSandboxQuickVote: (targetUserId: string | null) => void;
  onSandboxResetMatch: () => void;
}

export function RoomPage({
  socket,
  roomState,
  messages,
  roomError,
  seatNotice = null,
  reconnecting = false,
  onStartGame,
  onLeaveRoom,
  onKickPlayer,
  onMoveToSpectator,
  onInviteSpectatorToSeat,
  onRespondSeatInvite,
  onRequestSeat,
  onRespondSeatRequest,
  onUpdateSettings,
  onForceMute,
  onNightAction,
  onDayAction,
  onVote,
  onToggleSkipSpeaking,
  onModAdvancePhase,
  onPlayAgain,
  onSendChat,
  onSandboxSetPerspective,
  onSandboxQuickVote,
  onSandboxResetMatch,
}: RoomPageProps) {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editModalState, setEditModalState] = useState<{
    open: boolean;
    tab: 'timers' | 'roles';
  }>({ open: false, tab: 'timers' });
  const [dayTargetState, setDayTargetState] = useState<{ key: string; active: boolean }>({
    key: '',
    active: false,
  });

  const voice = useWebRTCVoice({
    socket,
    roomState,
  });

  const currentSeatCount = roomState.players.filter(
    (p) => !p.isSpectatorModerator && !p.isSpectator,
  ).length;
  const isDay = isDayPhaseClient(roomState.phase);
  const effectiveState =
    roomState.isSandbox && roomState.sandboxPerspectiveState
      ? roomState.sandboxPerspectiveState
      : roomState;

  const currentDayKey = `${effectiveState.phase}-${effectiveState.dayNumber}-${effectiveState.myUserId}-${effectiveState.dayPrompt?.roleId ?? ''}`;
  const isDayTargetArmed =
    dayTargetState.key === currentDayKey &&
    dayTargetState.active &&
    Boolean(effectiveState.dayPrompt) &&
    effectiveState.dayPrompt?.actionKind === 'select_target' &&
    !effectiveState.dayPrompt?.alreadyUsedToday;
  const setDayTargetArmed = (active: boolean) =>
    setDayTargetState({ key: currentDayKey, active });

  // Khi người chơi cần thao tác (hành động đêm / bỏ phiếu), đưa bảng nhắc pha lên trên
  // danh sách người chơi để người chơi bấm trực tiếp vào thẻ bên dưới.
  const needsAction =
    Boolean(effectiveState.nightPrompt) ||
    isDayTargetArmed ||
    (effectiveState.phase === 'DAY_VOTING' &&
      effectiveState.myIsAlive &&
      !effectiveState.myIsModerator &&
      !effectiveState.myIsSpectator);
  const mainColumnRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!needsAction) return;
    mainColumnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [needsAction, effectiveState.phase, effectiveState.myUserId]);

  let selectableTargetIds: string[] = [];
  let selectedTargetIds: string[] = [];
  let selectionBadge = '✓ Đã chọn';
  let selectionTone: CardSelectionTone = 'indigo';
  let selectionBadgesByUserId: Record<string, string> | undefined;
  let onSelectTarget: ((targetUserId: string) => void) | undefined;

  if (isDayTargetArmed && effectiveState.dayPrompt) {
    const dp = effectiveState.dayPrompt;
    selectableTargetIds = dp.validTargetIds;
    selectionBadge = dp.roleId === 'gunner' ? '🎯 Bắn' : '🌸 Bảo vệ';
    selectionTone = 'sky';
    onSelectTarget = (targetId) => {
      onDayAction(targetId);
      setDayTargetArmed(false);
    };
  } else if (
    effectiveState.nightPrompt &&
    effectiveState.nightPrompt.actionType !== 'choose_faction'
  ) {
    const prompt = effectiveState.nightPrompt;
    if (prompt.actionType === 'witch_decision') {
      if (prompt.canUsePoison) {
        selectableTargetIds = prompt.validTargetIds;
        selectedTargetIds = prompt.selectedTargetIds;
        selectionBadge = '☠️ Bình độc';
        selectionTone = 'purple';
        onSelectTarget = (targetId) => {
          const nextPoison = prompt.selectedTargetIds[0] === targetId ? null : targetId;
          const bothAllowed = Boolean(
            effectiveState.settings.roleRules.witch_both_potions_one_night,
          );
          const nextHeal = nextPoison && !bothAllowed ? false : Boolean(prompt.witchHealSelected);
          const currentHealTargetId =
            nextHeal
              ? (prompt.witchHealTargetId ?? prompt.healableVictimIds?.[0] ?? prompt.bittenVictimId ?? null)
              : null;
          onNightAction({
            targetUserIds: [],
            healVictim: nextHeal,
            healTargetId: currentHealTargetId,
            poisonTargetId: nextPoison,
            witchAction:
              nextHeal && nextPoison
                ? 'both'
                : nextHeal
                  ? 'heal'
                  : nextPoison
                    ? 'poison'
                    : 'none',
          });
        };
      }
    } else {
      const activeMode =
        prompt.actionModes?.find((m) => m.id === prompt.selectedActionMode) ??
        prompt.actionModes?.[0] ??
        null;
      const maxTargets = activeMode
        ? activeMode.maxTargets
        : prompt.actionType === 'select_two'
          ? 2
          : 1;

      if (prompt.roleId === 'lone_wolf' && (prompt.loneWolfHuntPoolIds?.length ?? 0) > 0) {
        const biteId: string | null = prompt.selectedTargetIds[0] ?? null;
        const huntId: string | null = prompt.loneWolfHuntTargetId ?? null;
        const huntPool = prompt.loneWolfHuntPoolIds ?? [];
        selectableTargetIds = prompt.validTargetIds;
        selectedTargetIds = [biteId, huntId].filter((id): id is string => Boolean(id));
        selectionTone = 'red';
        selectionBadge = '🐺 Đã chọn';
        selectionBadgesByUserId = {
          ...(biteId ? { [biteId]: '🐺 Cắn cùng bầy' } : {}),
          ...(huntId ? { [huntId]: '🩸 Săn đồng bọn' } : {}),
        };

        onSelectTarget = (targetId) => {
          let nextBite: string | null = biteId;
          let nextHunt: string | null = huntId;
          if (targetId === biteId) {
            nextBite = null;
          } else if (targetId === huntId) {
            nextHunt = null;
          } else if (huntPool.includes(targetId)) {
            nextHunt = targetId;
          } else {
            nextBite = targetId;
          }
          const nextTargets = [nextBite, nextHunt].filter((id): id is string => Boolean(id));
          onNightAction({ targetUserIds: nextTargets });
        };
      } else if (maxTargets > 0) {
        const isLoneWolfHunt =
          prompt.roleId === 'lone_wolf' && activeMode?.id === 'lone_wolf_hunt';
        selectableTargetIds = activeMode?.validTargetIds ?? prompt.validTargetIds;
        selectedTargetIds = isLoneWolfHunt
          ? prompt.loneWolfHuntTargetId
            ? [prompt.loneWolfHuntTargetId]
            : []
          : prompt.selectedTargetIds;
        const isWolfBite =
          (effectiveState.myFaction === 'WEREWOLF' || prompt.roleId === 'lone_wolf') &&
          activeMode?.id !== 'wolf_seer_inspect' &&
          activeMode?.id !== 'guardian_wolf_protect';
        selectionTone = isWolfBite ? 'red' : 'indigo';
        selectionBadge = isLoneWolfHunt
          ? '🩸 Săn Sói'
          : isWolfBite
            ? '🐺 Cắn'
            : prompt.roleId === 'seer' || activeMode?.id === 'wolf_seer_inspect'
              ? '🔮 Soi'
              : prompt.roleId === 'bodyguard' || activeMode?.id === 'guardian_wolf_protect'
                ? '🛡️ Bảo vệ'
                : prompt.roleId === 'hunter'
                  ? '🎯 Ngắm'
                  : '✓ Đã chọn';

        onSelectTarget = (targetId) => {
          const prev = selectedTargetIds;
          let next: string[];
          if (prev.includes(targetId)) {
            next = prev.filter((id) => id !== targetId);
          } else if (maxTargets === 1) {
            next = [targetId];
          } else if (prev.length >= maxTargets) {
            next = [...prev.slice(1), targetId];
          } else {
            next = [...prev, targetId];
          }
          onNightAction({
            targetUserIds: next,
            ...(activeMode ? { actionMode: activeMode.id } : {}),
          });
        };
      }
    }
  } else if (
    effectiveState.phase === 'DAY_VOTING' &&
    effectiveState.myIsAlive &&
    !effectiveState.myIsModerator &&
    !effectiveState.myIsSpectator
  ) {
    const myPlayer = effectiveState.players.find((p) => p.userId === effectiveState.myUserId);
    selectableTargetIds = effectiveState.players
      .filter((p) => p.isAlive && !p.isSpectatorModerator)
      .map((p) => p.userId);
    selectedTargetIds = myPlayer?.votedForUserId ? [myPlayer.votedForUserId] : [];
    selectionBadge = '🗳️ Đã vote';
    selectionTone = 'amber';
    onSelectTarget = (targetId) => {
      onVote(myPlayer?.votedForUserId === targetId ? null : targetId);
    };
  }

  const playerGrid = (
    <PlayerGrid
      roomState={effectiveState}
      onForceMute={onForceMute}
      onKickPlayer={onKickPlayer}
      onMoveToSpectator={onMoveToSpectator}
      onInviteSpectatorToSeat={onInviteSpectatorToSeat}
      onRespondSeatInvite={onRespondSeatInvite}
      onRequestSeat={onRequestSeat}
      onRespondSeatRequest={onRespondSeatRequest}
      selectableTargetIds={selectableTargetIds}
      selectedTargetIds={selectedTargetIds}
      selectionDisabled={Boolean(effectiveState.actionLocked)}
      selectionBadge={selectionBadge}
      selectionTone={selectionTone}
      selectionBadgesByUserId={selectionBadgesByUserId}
      onSelectTarget={onSelectTarget}
    />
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

        {reconnecting && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-300">
            🔄 Mạng đang chập chờn - hệ thống đang giữ chỗ và tự động kết nối lại phòng cho bạn...
          </div>
        )}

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

        {seatNotice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              isDay
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200'
            }`}
          >
            {seatNotice}
          </div>
        )}

        {roomState.isSandbox && (
          <SandboxControlPanel
            roomState={roomState}
            onSetPerspective={onSandboxSetPerspective}
            onQuickVote={onSandboxQuickVote}
            onResetMatch={onSandboxResetMatch}
            onOpenEditRoles={() => setEditModalState({ open: true, tab: 'roles' })}
          />
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          <div ref={mainColumnRef} className="scroll-mt-4 space-y-4 lg:col-span-8">
            <GameActionCenter
              roomState={effectiveState}
              section="prompt"
              dayTargetArmed={isDayTargetArmed}
              onToggleDayTargetArmed={() => setDayTargetArmed(!isDayTargetArmed)}
              onNightAction={onNightAction}
              onDayAction={onDayAction}
              onVote={onVote}
              onToggleSkipSpeaking={onToggleSkipSpeaking}
              onModAdvancePhase={onModAdvancePhase}
              onPlayAgain={onPlayAgain}
              onOpenEditRoles={() => setEditModalState({ open: true, tab: 'roles' })}
              onLeaveRoom={onLeaveRoom}
            />
            {playerGrid}
            <GameActionCenter
              roomState={effectiveState}
              section="info"
              dayTargetArmed={isDayTargetArmed}
              onToggleDayTargetArmed={() => setDayTargetArmed(!isDayTargetArmed)}
              onNightAction={onNightAction}
              onDayAction={onDayAction}
              onVote={onVote}
              onToggleSkipSpeaking={onToggleSkipSpeaking}
              onModAdvancePhase={onModAdvancePhase}
              onPlayAgain={onPlayAgain}
              onOpenEditRoles={() => setEditModalState({ open: true, tab: 'roles' })}
              onLeaveRoom={onLeaveRoom}
            />
          </div>

          <div className="lg:col-span-4">
            <CommunicationPanel
              roomState={effectiveState}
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
      <PhaseTransitionOverlay
        roomState={effectiveState}
        sandboxActionEffects={roomState.sandboxActionEffects ?? null}
      />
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
