import { useEffect, useState } from 'react';
import { BookOpen, Clock, LogOut, Mic, Moon, Play, Sliders, Sun } from 'lucide-react';
import type { SanitizedRoomState } from '@shared/index';
import { getPhaseLabel, isNightPhaseClient } from '../../utils/roleHelpers';

interface RoomHeaderProps {
  roomState: SanitizedRoomState;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onOpenRoleModal: () => void;
  onUpdateMicDuration: (seconds: number) => void;
}

export function RoomHeader({
  roomState,
  onStartGame,
  onLeaveRoom,
  onOpenRoleModal,
  onUpdateMicDuration,
}: RoomHeaderProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [micDraft, setMicDraft] = useState(roomState.settings.micDurationSec);
  const [prevSettingMic, setPrevSettingMic] = useState(roomState.settings.micDurationSec);

  if (roomState.settings.micDurationSec !== prevSettingMic) {
    setPrevSettingMic(roomState.settings.micDurationSec);
    setMicDraft(roomState.settings.micDurationSec);
  }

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
  const playingCount = roomState.players.filter((p) => !p.isSpectatorModerator).length;
  const canStart =
    isHost &&
    roomState.phase === 'LOBBY' &&
    playingCount === roomState.settings.maxPlayers;

  const isNight = isNightPhaseClient(roomState.phase);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/85 px-4 py-3.5 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            isNight
              ? 'bg-indigo-500/20 text-indigo-300'
              : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {isNight ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-white">{roomState.settings.roomName}</h1>
            <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              #{roomState.roomId}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-indigo-300">
              {getPhaseLabel(roomState.phase, roomState.dayNumber)}
            </span>
            {remainingSec !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                <Clock className="h-3 w-3" />
                {remainingSec}s
              </span>
            )}
            {roomState.isWaitingManualAdvance && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300">
                <Sliders className="h-3 w-3" />
                Chờ Quản trò chuyển pha
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isHost && (
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs">
            <Mic className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-slate-400">Mic (s):</span>
            <input
              type="number"
              min={5}
              max={300}
              value={micDraft}
              onChange={(e) => setMicDraft(Number(e.target.value) || 5)}
              className="w-12 rounded-md border border-white/10 bg-slate-900 px-1.5 py-0.5 text-center text-xs text-white"
            />
            <button
              type="button"
              onClick={() => onUpdateMicDuration(micDraft)}
              className="rounded-lg bg-indigo-500/20 px-2 py-0.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/35"
            >
              Áp dụng
            </button>
          </div>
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
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          <BookOpen className="h-3.5 w-3.5 text-indigo-300" />
          <span>Xem Role</span>
        </button>

        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Outgame</span>
        </button>
      </div>
    </header>
  );
}
