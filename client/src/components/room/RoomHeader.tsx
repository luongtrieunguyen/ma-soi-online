import { useEffect, useState } from 'react';
import { BookOpen, Check, Clock, Copy, Eye, LogOut, Mic, Moon, Play, Sliders, Sun } from 'lucide-react';
import type { SanitizedRoomState } from '@shared/index';
import { getPhaseLabel, isDayPhaseClient, isNightPhaseClient } from '../../utils/roleHelpers';

interface RoomHeaderProps {
  roomState: SanitizedRoomState;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onOpenRoleModal: () => void;
  onOpenSettingsModal: (tab: 'timers' | 'roles') => void;
}

export function RoomHeader({
  roomState,
  onStartGame,
  onLeaveRoom,
  onOpenRoleModal,
  onOpenSettingsModal,
}: RoomHeaderProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/room/${roomState.roomId}`
      : `/room/${roomState.roomId}`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback: ignore if clipboard blocked
    }
  };

  useEffect(() => {
    if (!roomState.phaseEndsAt) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [roomState.phaseEndsAt]);

  const remainingSec = roomState.phaseEndsAt
    ? Math.max(0, Math.ceil((roomState.phaseEndsAt - nowMs) / 1000))
    : null;

  const isHost = Boolean(
    roomState.players.find((p) => p.userId === roomState.myUserId)?.isHost,
  );
  const playingCount = roomState.players.filter(
    (p) => !p.isSpectatorModerator && !p.isSpectator,
  ).length;
  const canStart =
    isHost &&
    roomState.phase === 'LOBBY' &&
    playingCount === roomState.settings.maxPlayers;

  const isNight = isNightPhaseClient(roomState.phase);
  const isDay = isDayPhaseClient(roomState.phase);
  const canEditRoles = roomState.phase === 'LOBBY' || roomState.phase === 'GAME_OVER';

  return (
    <header
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 backdrop-blur-xl transition-colors duration-300 ${
        isDay
          ? 'border-slate-200 bg-white/95 shadow-sm'
          : 'border-white/10 bg-slate-900/85'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            isNight
              ? 'bg-indigo-500/20 text-indigo-300'
              : isDay
                ? 'bg-amber-100 text-amber-600'
                : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {isNight ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className={`text-base font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>
              {roomState.settings.roomName}
            </h1>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                isDay ? 'bg-slate-100 text-slate-600' : 'bg-white/10 text-slate-300'
              }`}
            >
              #{roomState.roomId}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
            <span className={`font-semibold ${isDay ? 'text-amber-700' : 'text-indigo-300'}`}>
              {getPhaseLabel(roomState.phase, roomState.dayNumber)}
            </span>
            {remainingSec !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] ${
                  isDay ? 'bg-amber-100 text-amber-800' : 'bg-white/10 text-amber-200'
                }`}
              >
                <Clock className="h-3 w-3" />
                {remainingSec}s
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                isDay
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              <Mic className="h-3 w-3" />
              {roomState.settings.micUnlimited ? 'Mic: ∞' : `Mic: ${roomState.settings.micDurationSec}s`}
            </span>
            {roomState.myIsSpectator && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isDay ? 'bg-purple-100 text-purple-800' : 'bg-purple-500/20 text-purple-300'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Đang xem trận</span>
              </span>
            )}
            {roomState.isWaitingManualAdvance && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] ${
                  isDay ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <Sliders className="h-3 w-3" />
                Chờ Quản trò chuyển pha
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!roomState.isSandbox && (
          <div
            className={`flex items-center overflow-hidden rounded-xl border ${
              isDay
                ? 'border-slate-200 bg-slate-100 text-slate-700'
                : 'border-white/15 bg-slate-950/70 text-slate-200'
            }`}
          >
            <input
              type="text"
              readOnly
              value={shareUrl}
              onClick={(e) => e.currentTarget.select()}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Đường dẫn chia sẻ phòng"
              className={`w-32 truncate bg-transparent px-2.5 py-1.5 font-mono text-[11px] outline-none sm:w-40 ${
                isDay ? 'text-slate-700' : 'text-slate-200'
              }`}
              title={shareUrl}
            />
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className={`inline-flex shrink-0 items-center gap-1 border-l px-2.5 py-1.5 text-[11px] font-semibold transition ${
                copiedLink
                  ? 'border-emerald-500/30 bg-emerald-500/20 text-emerald-400'
                  : isDay
                    ? 'border-slate-200 bg-white text-indigo-600 hover:bg-slate-50'
                    : 'border-white/10 bg-white/5 text-indigo-300 hover:bg-white/15'
              }`}
              title="Copy link mời bạn bè"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLink ? 'Đã copy' : 'Copy'}</span>
            </button>
          </div>
        )}

        {isHost && (
          <button
            type="button"
            onClick={() => onOpenSettingsModal('timers')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              isDay
                ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
            }`}
            title={canEditRoles ? 'Chỉnh Role & Thời Gian' : 'Chỉnh Thời Gian'}
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>
        )}

        {isHost && roomState.phase === 'LOBBY' && (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStartGame}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              Bắt đầu ({playingCount}/{roomState.settings.maxPlayers})
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRoleModal}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
            isDay
              ? 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
          }`}
        >
          <BookOpen className={`h-3.5 w-3.5 ${isDay ? 'text-indigo-600' : 'text-indigo-300'}`} />
          <span>Xem Role</span>
        </button>

        <button
          type="button"
          onClick={onLeaveRoom}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
            isDay
              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
          }`}
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Outgame</span>
        </button>
      </div>
    </header>
  );
}
