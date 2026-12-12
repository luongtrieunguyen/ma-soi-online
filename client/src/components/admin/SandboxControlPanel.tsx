import { FlaskConical, RotateCcw, Shield, Sliders, SkipForward, Skull, Users } from 'lucide-react';
import type { SanitizedRoomState } from '@shared/index';
import { getRoleName, isDayPhaseClient, isNightPhaseClient } from '../../utils/roleHelpers';

interface SandboxControlPanelProps {
  roomState: SanitizedRoomState;
  onSetPerspective: (npcUserId: string | null) => void;
  onQuickVote: (targetUserId: string | null) => void;
  onResetMatch: () => void;
  onOpenEditRoles: () => void;
}

export function SandboxControlPanel({
  roomState,
  onSetPerspective,
  onQuickVote,
  onResetMatch,
  onOpenEditRoles,
}: SandboxControlPanelProps) {
  if (!roomState.isSandbox) return null;

  const isDay = isDayPhaseClient(roomState.phase);
  const isNight = isNightPhaseClient(roomState.phase);
  const npcs = roomState.sandboxNpcs ?? [];
  const activeNpcId = roomState.sandboxViewingNpcId ?? null;
  const canEditRoles = roomState.phase === 'LOBBY' || roomState.phase === 'GAME_OVER';

  return (
    <div
      className={`space-y-3.5 rounded-2xl border p-4 ${
        isDay
          ? 'border-amber-300 bg-amber-50/90 text-slate-900 shadow-sm'
          : 'border-amber-400/35 bg-amber-950/20 text-slate-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical className={`h-4 w-4 ${isDay ? 'text-amber-700' : 'text-amber-400'}`} />
          <span className={`text-xs font-bold uppercase tracking-wider ${isDay ? 'text-amber-800' : 'text-amber-300'}`}>
            Bảng Điều Khiển Phòng Ảo Sandbox
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canEditRoles}
            onClick={onOpenEditRoles}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isDay
                ? 'border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50'
                : 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
            }`}
            title={canEditRoles ? 'Chỉnh lại bộ Role cho ván mới' : 'Bấm Tạo ván mới hoặc đợi hết trận để đổi Role'}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Đổi Role</span>
          </button>

          {roomState.phase !== 'LOBBY' && (
            <button
              type="button"
              onClick={onResetMatch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tạo ván mới ngay</span>
            </button>
          )}
        </div>
      </div>

      {/* Bộ chuyển góc nhìn Quản trò / từng NPC */}
      {npcs.length > 0 && (
        <div className="space-y-2">
          <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${isDay ? 'text-slate-600' : 'text-slate-300'}`}>
            <Users className="h-3.5 w-3.5" />
            <span>Chọn góc nhìn thao tác (Quản trò hoặc nhập vai từng NPC):</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSetPerspective(null)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                activeNpcId === null
                  ? 'border-amber-500 bg-amber-500 text-slate-950 shadow'
                  : isDay
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/15 bg-slate-900/70 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Quản trò</span>
            </button>

            {npcs.map((npc) => {
              const isSelected = activeNpcId === npc.userId;
              return (
                <button
                  key={npc.userId}
                  type="button"
                  onClick={() => onSetPerspective(npc.userId)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-500 font-bold text-white shadow'
                      : !npc.isAlive
                        ? isDay
                          ? 'border-slate-200 bg-slate-100 text-slate-400'
                          : 'border-white/5 bg-slate-950/60 text-slate-500'
                        : isDay
                          ? 'border-slate-300 bg-white text-slate-800 hover:border-indigo-400'
                          : 'border-white/10 bg-slate-900/75 text-slate-200 hover:border-indigo-400/50'
                  }`}
                >
                  <span>
                    #{npc.seatNumber} {npc.displayName}
                  </span>
                  {npc.roleId && (
                    <span className={`text-[10px] ${isSelected ? 'text-indigo-100' : isDay ? 'text-indigo-600' : 'text-indigo-300'}`}>
                      · {getRoleName(npc.roleId)}
                    </span>
                  )}
                  {!npc.isAlive && <Skull className="h-3 w-3 text-rose-500" />}
                  {isNight && npc.isAlive && npc.hasNightActionNow && (
                    <span>{npc.nightActionDone ? '✅' : '⏳'}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Điều khiển vote nhanh ban ngày của Admin */}
      {roomState.phase === 'DAY_VOTING' && (
        <div
          className={`space-y-2 rounded-xl border p-3 ${
            isDay ? 'border-amber-300 bg-white/80' : 'border-amber-400/25 bg-slate-950/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-semibold ${isDay ? 'text-amber-800' : 'text-amber-200'}`}>
              ⚡ Vote tổng Sandbox (bỏ qua hoặc treo cổ ngay không cần bấm từng NPC):
            </span>
            <button
              type="button"
              onClick={() => onQuickVote(null)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                isDay
                  ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Bỏ qua bỏ phiếu</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {npcs
              .filter((npc) => npc.isAlive)
              .map((npc) => (
                <button
                  key={npc.userId}
                  type="button"
                  onClick={() => onQuickVote(npc.userId)}
                  className="rounded-lg bg-rose-500/85 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                >
                  Treo #{npc.seatNumber} {npc.displayName}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
