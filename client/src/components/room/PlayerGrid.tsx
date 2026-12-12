import { useEffect, useState } from 'react';
import { CircleHelp, Crown, Heart, Mic, MicOff, Skull, ThumbsDown, ThumbsUp, UserX, Vote, WifiOff } from 'lucide-react';
import type { RoomPlayerView, SanitizedRoomState, SeerVerdict } from '@shared/index';
import { getAvatarGradient, getRoleName, isDayPhaseClient } from '../../utils/roleHelpers';

interface PlayerGridProps {
  roomState: SanitizedRoomState;
  onForceMute: (targetUserId: string) => void;
  onKickPlayer: (targetUserId: string) => void;
}

export function PlayerGrid({ roomState, onForceMute, onKickPlayer }: PlayerGridProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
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

  const renderCard = (player: RoomPlayerView) => {
    const isMe = player.userId === roomState.myUserId;
    const micSecLeft =
      player.isMicOn && player.micEndsAt
        ? Math.max(0, Math.ceil((player.micEndsAt - nowMs) / 1000))
        : 0;

    return (
      <div
        key={player.userId}
        data-player-card={player.userId}
        className={`relative flex flex-col justify-between rounded-2xl border p-3.5 transition ${
          !player.isAlive && !player.isSpectatorModerator
            ? isDay
              ? 'border-slate-200 bg-slate-100/80 opacity-65'
              : 'border-white/5 bg-slate-950/60 opacity-60'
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
        }`}
      >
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
              <button
                type="button"
                onClick={() => onKickPlayer(player.userId)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                  isDay
                    ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                    : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/35'
                }`}
                title="Mời người chơi này ra khỏi phòng"
              >
                <UserX className="h-3 w-3" />
                <span>Kick</span>
              </button>
            )}
            {amIHost && player.isMicOn && !isMe && (
              <button
                type="button"
                onClick={() => onForceMute(player.userId)}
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

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {seatedPlayers.map(renderCard)}
      </div>

      {spectators.length > 0 && (
        <div
          className={`rounded-2xl border px-4 py-3 ${
            isDay ? 'border-slate-200 bg-white shadow-sm' : 'border-white/10 bg-slate-900/60'
          }`}
        >
          <div
            className={`mb-2 text-[11px] font-semibold uppercase tracking-wider ${
              isDay ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            👀 Khán giả đang xem trận ({spectators.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {spectators.map((spec) => {
              const isMe = spec.userId === roomState.myUserId;
              return (
                <div
                  key={spec.userId}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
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
                  {!spec.isConnected && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-500">
                      <WifiOff className="h-3 w-3" /> Mất mạng
                    </span>
                  )}
                  {amIHost && (roomState.phase === 'LOBBY' || roomState.phase === 'GAME_OVER') && !isMe && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(spec.userId)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        isDay
                          ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                          : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/35'
                      }`}
                    >
                      Kick
                    </button>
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

/** 👍 đỏ = phe Sói · 👎 xanh lá = phe Dân · ? tím = phe độc lập */
function SeerVerdictBadge({ verdict }: { verdict: SeerVerdict }) {
  if (verdict === 'wolf') {
    return (
      <span title="Tiên Tri soi: phe Sói" className="inline-flex items-center gap-1 rounded-lg bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">
        <ThumbsUp className="h-3 w-3" /> Sói
      </span>
    );
  }
  if (verdict === 'villager') {
    return (
      <span title="Tiên Tri soi: phe Dân" className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
        <ThumbsDown className="h-3 w-3" /> Dân
      </span>
    );
  }
  return (
    <span title="Tiên Tri soi: phe độc lập" className="inline-flex items-center gap-1 rounded-lg bg-purple-500 px-2 py-0.5 text-[10px] font-bold text-white">
      <CircleHelp className="h-3 w-3" /> Độc lập
    </span>
  );
}
