import { useEffect, useState } from 'react';
import {
  Crown,
  Eye,
  Heart,
  Mic,
  MicOff,
  MoreHorizontal,
  Skull,
  ThumbsDown,
  ThumbsUp,
  UserPlus,
  UserX,
  Vote,
  WifiOff,
} from 'lucide-react';
import type { RoomPlayerView, SanitizedRoomState, SeerVerdict } from '@shared/index';
import { getAvatarGradient, getRoleName, isDayPhaseClient } from '../../utils/roleHelpers';

export type CardSelectionTone = 'indigo' | 'red' | 'amber' | 'purple' | 'sky';

interface PlayerGridProps {
  roomState: SanitizedRoomState;
  onForceMute: (targetUserId: string) => void;
  onKickPlayer: (targetUserId: string) => void;
  onMoveToSpectator?: (targetUserId: string) => void;
  onInviteSpectatorToSeat?: (targetUserId: string) => void;
  onRespondSeatInvite?: (accept: boolean) => void;
  onRequestSeat?: () => void;
  onRespondSeatRequest?: (targetUserId: string, accept: boolean) => void;
  selectableTargetIds?: string[];
  selectedTargetIds?: string[];
  selectionDisabled?: boolean;
  selectionBadge?: string;
  selectionTone?: CardSelectionTone;
  selectionBadgesByUserId?: Record<string, string>;
  onSelectTarget?: (targetUserId: string) => void;
}

export function PlayerGrid({
  roomState,
  onForceMute,
  onKickPlayer,
  onMoveToSpectator,
  onInviteSpectatorToSeat,
  onRespondSeatInvite,
  onRequestSeat,
  onRespondSeatRequest,
  selectableTargetIds = [],
  selectedTargetIds = [],
  selectionDisabled = false,
  selectionBadge = '✓ Đã chọn',
  selectionTone = 'indigo',
  selectionBadgesByUserId,
  onSelectTarget,
}: PlayerGridProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [openMenuUserId, setOpenMenuUserId] = useState<string | null>(null);
  const hasAnyMicOn = roomState.players.some((p) => p.isMicOn && p.micEndsAt);

  useEffect(() => {
    if (!hasAnyMicOn) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [hasAnyMicOn]);

  const amIHost = Boolean(
    roomState.players.find((p) => p.userId === roomState.myUserId)?.isHost,
  );
  const isDay = isDayPhaseClient(roomState.phase);

  // Kết quả soi của Tiên Tri (chỉ người soi nhận được dữ liệu này): người → kết quả mới nhất
  const seerVerdicts = new Map<string, SeerVerdict>();
  for (const item of roomState.seerHistory) {
    if (item.verdict) seerVerdicts.set(item.targetUserId, item.verdict);
  }

  const selectableSet = new Set(selectableTargetIds);
  const selectedSet = new Set(selectedTargetIds);

  const selectedCardClass: Record<CardSelectionTone, string> = {
    indigo: isDay
      ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/60 shadow-md shadow-indigo-500/15'
      : 'border-indigo-400 bg-indigo-500/20 ring-2 ring-indigo-400/70 shadow-lg shadow-indigo-500/20',
    red: isDay
      ? 'border-2 border-rose-600 bg-rose-50 ring-2 ring-rose-500/80 shadow-md shadow-rose-500/20'
      : 'border-2 border-red-500 bg-red-500/25 ring-2 ring-red-500/85 shadow-lg shadow-red-500/30',
    amber: isDay
      ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/65 shadow-md shadow-amber-500/15'
      : 'border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/70 shadow-lg shadow-amber-500/20',
    purple: isDay
      ? 'border-purple-500 bg-purple-50 ring-2 ring-purple-500/60 shadow-md shadow-purple-500/15'
      : 'border-purple-400 bg-purple-500/20 ring-2 ring-purple-400/70 shadow-lg shadow-purple-500/20',
    sky: isDay
      ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-500/60 shadow-md shadow-sky-500/15'
      : 'border-sky-400 bg-sky-500/20 ring-2 ring-sky-400/70 shadow-lg shadow-sky-500/20',
  };

  const hoverCardClass: Record<CardSelectionTone, string> = {
    indigo: 'cursor-pointer hover:border-indigo-400 hover:ring-1 hover:ring-indigo-400/50',
    red: 'cursor-pointer hover:border-red-400 hover:ring-1 hover:ring-red-400/50',
    amber: 'cursor-pointer hover:border-amber-400 hover:ring-1 hover:ring-amber-400/50',
    purple: 'cursor-pointer hover:border-purple-400 hover:ring-1 hover:ring-purple-400/50',
    sky: 'cursor-pointer hover:border-sky-400 hover:ring-1 hover:ring-sky-400/50',
  };

  const badgeToneClass: Record<CardSelectionTone, string> = {
    indigo: 'bg-indigo-600 text-white',
    red: 'bg-red-600 text-white',
    amber: 'bg-amber-500 text-slate-950',
    purple: 'bg-purple-600 text-white',
    sky: 'bg-sky-600 text-white',
  };

  const renderCard = (player: RoomPlayerView) => {
    const isMe = player.userId === roomState.myUserId;
    const isSelectable = Boolean(onSelectTarget) && selectableSet.has(player.userId);
    const isSelected = selectedSet.has(player.userId);
    const canClickCard = isSelectable && !selectionDisabled;
    const micSecLeft =
      player.isMicOn && player.micEndsAt
        ? Math.max(0, Math.ceil((player.micEndsAt - nowMs) / 1000))
        : 0;

    return (
      <div
        key={player.userId}
        data-player-card={player.userId}
        role={canClickCard ? 'button' : undefined}
        tabIndex={canClickCard ? 0 : undefined}
        onClick={canClickCard ? () => onSelectTarget?.(player.userId) : undefined}
        onKeyDown={
          canClickCard
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTarget?.(player.userId);
                }
              }
            : undefined
        }
        className={`relative flex flex-col justify-between rounded-2xl border p-3.5 transition ${
          isSelected
            ? `${selectedCardClass[selectionTone]} ${canClickCard ? 'cursor-pointer' : ''}`
            : !player.isAlive && !player.isSpectatorModerator
              ? isDay
                ? `border-slate-200 bg-slate-100/80 ${canClickCard ? 'opacity-90' : 'opacity-65'}`
                : `border-white/5 bg-slate-950/60 ${canClickCard ? 'opacity-90' : 'opacity-60'}`
              : player.isMicOn
                ? isDay
                  ? 'border-emerald-400 bg-emerald-50 shadow-md shadow-emerald-500/10'
                  : 'border-emerald-400/70 bg-emerald-500/10 shadow-lg shadow-emerald-500/10'
                : isMe
                  ? isDay
                    ? 'border-indigo-400 bg-indigo-50/70 shadow-sm'
                    : 'border-indigo-400/50 bg-indigo-500/10'
                  : isDay
                    ? 'border-slate-200 bg-white shadow-sm'
                    : 'border-white/10 bg-slate-900/75'
        } ${canClickCard && !isSelected ? hoverCardClass[selectionTone] : ''}`}
      >
        {isSelected && (
          <span
            className={`absolute -top-2.5 right-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow ${badgeToneClass[selectionTone]}`}
          >
            {selectionBadgesByUserId?.[player.userId] ?? selectionBadge}
          </span>
        )}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${getAvatarGradient(
                  player.avatarKey,
                )} text-sm font-bold text-white`}
              >
                {player.displayName.charAt(0).toUpperCase()}
              </div>
              {player.isMicOn && (
                <span
                  className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-white ring-2 ${
                    isDay ? 'ring-white' : 'ring-slate-900'
                  }`}
                >
                  <Mic className="h-2.5 w-2.5" />
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className={`truncate text-xs font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>
                  {player.displayName}
                  {isMe && (
                    <span className={`ml-1 text-[10px] ${isDay ? 'text-indigo-600' : 'text-indigo-300'}`}>
                      (Bạn)
                    </span>
                  )}
                </span>
                {player.isHost && (
                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
              </div>
              <div
                className={`mt-0.5 flex flex-wrap items-center gap-1 text-[10px] ${
                  isDay ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {player.isSpectatorModerator ? (
                  <span
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      isDay ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    Quản trò
                  </span>
                ) : (
                  <span>Ghế #{player.seatNumber}</span>
                )}
                {!player.isConnected && (
                  <span className="inline-flex items-center gap-0.5 text-rose-500">
                    <WifiOff className="h-3 w-3" /> Mất mạng
                  </span>
                )}
              </div>
            </div>
          </div>

          {!player.isAlive && !player.isSpectatorModerator && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isDay ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              <Skull className="h-3 w-3" /> Đã chết
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {player.revealedRoleId && (
              <span
                className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                  isDay ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-500/20 text-indigo-200'
                }`}
              >
                {getRoleName(player.revealedRoleId)}
              </span>
            )}
            {seerVerdicts.has(player.userId) && (
              <SeerVerdictBadge verdict={seerVerdicts.get(player.userId)!} />
            )}
            {player.isWolfTeammate && (
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                  isDay ? 'bg-red-100 text-red-700' : 'bg-red-500/20 text-red-300'
                }`}
              >
                Đồng bọn Sói
              </span>
            )}
            {(player.wolfVoteCount ?? 0) > 0 && (
              <span
                title="Số Sói đang chọn cắn"
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isDay ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/25 text-rose-200'
                }`}
              >
                🐺 {player.wolfVoteCount}
              </span>
            )}
            {player.isLoverPartner && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                  isDay ? 'bg-pink-100 text-pink-700' : 'bg-pink-500/20 text-pink-300'
                }`}
              >
                <Heart className="h-3 w-3" /> Người yêu
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {player.isMicOn && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                  isDay
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                🎙 {player.micEndsAt === null ? '∞' : `${micSecLeft}s`}
              </span>
            )}
            {amIHost && (roomState.phase === 'LOBBY' || roomState.phase === 'GAME_OVER') && !isMe && (
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuUserId((cur) => (cur === player.userId ? null : player.userId));
                  }}
                  className={`inline-flex items-center rounded-lg p-1 ${
                    isDay
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                  title="Tùy chọn người chơi"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
                {openMenuUserId === player.userId && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute right-0 bottom-7 z-30 w-40 rounded-xl border p-1 shadow-xl ${
                      isDay
                        ? 'border-slate-200 bg-white text-slate-800'
                        : 'border-white/15 bg-slate-900 text-slate-100'
                    }`}
                  >
                    {!roomState.isSandbox &&
                      !player.isBot &&
                      !player.isSpectatorModerator &&
                      onMoveToSpectator && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuUserId(null);
                            onMoveToSpectator(player.userId);
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium ${
                            isDay ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5 text-purple-400" />
                          <span>Khán giả</span>
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuUserId(null);
                        onKickPlayer(player.userId);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-rose-500 ${
                        isDay ? 'hover:bg-rose-50' : 'hover:bg-rose-500/15'
                      }`}
                    >
                      <UserX className="h-3.5 w-3.5" />
                      <span>Kick</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {amIHost && player.isMicOn && !isMe && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onForceMute(player.userId);
                }}
                className={`rounded-lg p-1 ${
                  isDay
                    ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                    : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/35'
                }`}
                title="Tắt mic người chơi này"
              >
                <MicOff className="h-3 w-3" />
              </button>
            )}
            {roomState.phase === 'DAY_VOTING' && player.voteCount > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  isDay ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                <Vote className="h-3 w-3" /> {player.voteCount}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const seatedPlayers = roomState.players.filter((p) => !p.isSpectator);
  const spectators = roomState.players.filter((p) => p.isSpectator);
  const playingSeatCount = seatedPlayers.filter((p) => !p.isSpectatorModerator).length;
  const hasOpenSeat = playingSeatCount < roomState.settings.maxPlayers;
  const isWaitingPhase = roomState.phase === 'LOBBY' || roomState.phase === 'GAME_OVER';
  const pendingInvites = new Set(roomState.pendingSeatInviteUserIds ?? []);
  const pendingRequests = new Set(roomState.pendingSeatRequestUserIds ?? []);
  const myInvitePending = Boolean(roomState.myIsSpectator && pendingInvites.has(roomState.myUserId));
  const myRequestPending = Boolean(roomState.myIsSpectator && pendingRequests.has(roomState.myUserId));

  return (
    <div className="space-y-3">
      {myInvitePending && isWaitingPhase && onRespondSeatInvite && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
            isDay
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 shadow-sm'
              : 'border-emerald-400/40 bg-emerald-950/35 text-emerald-100'
          }`}
        >
          <span className="text-xs font-semibold">
            🪑 Chủ phòng mời bạn lên ghế người chơi! Bạn có muốn tham gia ván đấu không?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRespondSeatInvite(true)}
              className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-400"
            >
              Đồng ý lên ghế
            </button>
            <button
              type="button"
              onClick={() => onRespondSeatInvite(false)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                isDay
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              Từ chối
            </button>
          </div>
        </div>
      )}

      {amIHost && isWaitingPhase && pendingRequests.size > 0 && onRespondSeatRequest && (
        <div
          className={`space-y-2 rounded-2xl border px-4 py-3 ${
            isDay
              ? 'border-indigo-300 bg-indigo-50 text-indigo-900 shadow-sm'
              : 'border-indigo-400/40 bg-indigo-950/30 text-indigo-100'
          }`}
        >
          {spectators
            .filter((s) => pendingRequests.has(s.userId))
            .map((spec) => (
              <div key={spec.userId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  🪑 <strong>{spec.displayName}</strong> xin lên ghế người chơi
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasOpenSeat}
                    onClick={() => onRespondSeatRequest(spec.userId, true)}
                    className="rounded-lg bg-indigo-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-400 disabled:opacity-40"
                  >
                    Đồng ý
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondSeatRequest(spec.userId, false)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      isDay
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {seatedPlayers.map(renderCard)}
      </div>

      {spectators.length > 0 && (
        <div
          className={`rounded-2xl border px-4 py-3 ${
            isDay ? 'border-slate-200 bg-white shadow-sm' : 'border-white/10 bg-slate-900/60'
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                isDay ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Khán giả ({spectators.length}/{roomState.settings.maxSpectators})</span>
            </div>

            {roomState.myIsSpectator && isWaitingPhase && onRequestSeat && !myInvitePending && (
              <button
                type="button"
                disabled={myRequestPending || !hasOpenSeat}
                onClick={onRequestSeat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>
                  {myRequestPending
                    ? 'Đã xin lên ghế ✓'
                    : hasOpenSeat
                      ? 'Xin lên ghế chơi'
                      : 'Phòng đã đủ ghế'}
                </span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {spectators.map((spec) => {
              const isMe = spec.userId === roomState.myUserId;
              const isInvited = pendingInvites.has(spec.userId);
              return (
                <div
                  key={spec.userId}
                  className={`relative inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
                    isMe
                      ? isDay
                        ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                        : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                      : isDay
                        ? 'border-slate-200 bg-slate-50 text-slate-700'
                        : 'border-white/10 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <span className="font-semibold">
                    {spec.displayName}
                    {isMe && ' (Bạn)'}
                  </span>
                  {isInvited && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                      Đã mời
                    </span>
                  )}
                  {!spec.isConnected && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-500">
                      <WifiOff className="h-3 w-3" /> Mất mạng
                    </span>
                  )}
                  {amIHost && isWaitingPhase && !isMe && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuUserId((cur) => (cur === spec.userId ? null : spec.userId))
                        }
                        className={`rounded p-0.5 ${
                          isDay
                            ? 'text-slate-600 hover:bg-slate-200'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                        title="Tùy chọn khán giả"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                      {openMenuUserId === spec.userId && (
                        <div
                          className={`absolute right-0 bottom-7 z-30 w-40 rounded-xl border p-1 shadow-xl ${
                            isDay
                              ? 'border-slate-200 bg-white text-slate-800'
                              : 'border-white/15 bg-slate-900 text-slate-100'
                          }`}
                        >
                          {onInviteSpectatorToSeat && (
                            <button
                              type="button"
                              disabled={!hasOpenSeat || isInvited}
                              onClick={() => {
                                setOpenMenuUserId(null);
                                onInviteSpectatorToSeat(spec.userId);
                              }}
                              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium disabled:opacity-40 ${
                                isDay ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                              }`}
                            >
                              <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                              <span>{isInvited ? 'Đã mời lên chơi' : 'Mời lên chơi'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuUserId(null);
                              onKickPlayer(spec.userId);
                            }}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-rose-500 ${
                              isDay ? 'hover:bg-rose-50' : 'hover:bg-rose-500/15'
                            }`}
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Kick</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** 👍 đỏ = phe Sói · 👎 xanh lá = phe Dân */
function SeerVerdictBadge({ verdict }: { verdict: SeerVerdict }) {
  if (verdict === 'wolf') {
    return (
      <span title="Tiên Tri soi: phe Sói" className="inline-flex items-center gap-1 rounded-lg bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
        <ThumbsUp className="h-3 w-3" /> Sói
      </span>
    );
  }
  return (
    <span title="Tiên Tri soi: phe Dân" className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
      <ThumbsDown className="h-3 w-3" /> Dân
    </span>
  );
}
