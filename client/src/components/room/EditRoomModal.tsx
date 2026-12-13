import { useState } from 'react';
import { Clock, Save, Sliders, X } from 'lucide-react';
import type { GamePhase, RoomSettings } from '@shared/index';
import { RoleDeckConfigurator } from '../roles/RoleDeckConfigurator';

interface EditRoomModalProps {
  open: boolean;
  onClose: () => void;
  phase: GamePhase;
  currentSettings: RoomSettings;
  currentSeatCount: number;
  initialTab?: 'timers' | 'roles';
  onSaveSettings: (patch: Partial<RoomSettings>) => void;
}

export function EditRoomModal({
  open,
  onClose,
  phase,
  currentSettings,
  currentSeatCount,
  initialTab = 'timers',
  onSaveSettings,
}: EditRoomModalProps) {
  const [draft, setDraft] = useState<RoomSettings>(currentSettings);
  const [prevOpen, setPrevOpen] = useState(open);
  const [tab, setTab] = useState<'timers' | 'roles'>(initialTab);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setDraft(currentSettings);
    setTab(initialTab);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  if (!open) return null;

  const canEditRoles = phase === 'LOBBY' || phase === 'GAME_OVER';
  const totalRoles = Object.values(draft.roleCounts).reduce(
    (sum, c) => sum + (c > 0 ? c : 0),
    0,
  );
  const rolesValid = !canEditRoles || totalRoles === draft.maxPlayers;

  const clampRange = (val: number, min: number, max: number, fallback: number) =>
    Number.isFinite(val) && val > 0 ? Math.min(max, Math.max(min, Math.round(val))) : fallback;

  const handleSave = () => {
    const patch: Partial<RoomSettings> = {
      micUnlimited: draft.micUnlimited,
      micDurationSec: clampRange(draft.micDurationSec, 5, 300, currentSettings.micDurationSec),
      daySpeakingDurationSec: clampRange(
        draft.daySpeakingDurationSec,
        20,
        600,
        currentSettings.daySpeakingDurationSec,
      ),
      dayVotingDurationSec: clampRange(
        draft.dayVotingDurationSec,
        15,
        240,
        currentSettings.dayVotingDurationSec,
      ),
      nightStageDurationSec: clampRange(
        draft.nightStageDurationSec,
        15,
        240,
        currentSettings.nightStageDurationSec,
      ),
      witchStageDurationSec: clampRange(
        draft.witchStageDurationSec,
        10,
        120,
        currentSettings.witchStageDurationSec,
      ),
      postGameDurationSec: clampRange(
        draft.postGameDurationSec,
        15,
        300,
        currentSettings.postGameDurationSec,
      ),
      allowModNightVoice: draft.allowModNightVoice,
      revealRolesToDead: draft.revealRolesToDead,
      maxSpectators: Number.isFinite(draft.maxSpectators)
        ? Math.min(10, Math.max(0, Math.round(draft.maxSpectators)))
        : currentSettings.maxSpectators,
    };

    if (canEditRoles) {
      patch.maxPlayers = draft.maxPlayers;
      patch.hostMode = draft.hostMode;
      patch.roleCounts = draft.roleCounts;
      patch.roleRules = draft.roleRules;
    }

    onSaveSettings(patch);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Cài đặt phòng</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-white/10 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('timers')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'timers'
                ? 'bg-indigo-500 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Thời gian</span>
          </button>
          <button
            type="button"
            disabled={!canEditRoles}
            onClick={() => setTab('roles')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              tab === 'roles'
                ? 'bg-indigo-500 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Bộ Role {canEditRoles ? '' : '(Chỉ sửa ở Chờ / Tổng kết)'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'timers' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Thời gian giữ Mic</span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-300">
                    <input
                      type="checkbox"
                      checked={draft.micUnlimited}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, micUnlimited: e.target.checked }))
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <span>Mic vĩnh viễn</span>
                  </label>
                </div>
                {!draft.micUnlimited && (
                  <div>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={draft.micDurationSec}
                      onChange={(e) => {
                        const val = Math.min(300, Math.max(5, Number(e.target.value) || 5));
                        setDraft((d) => ({ ...d, micDurationSec: val }));
                      }}
                      className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white outline-none"
                    />
                    {/* <p className="mt-1 text-[11px] text-slate-400">
                      Cho phép nhập từ 5 đến tối đa 300 giây.
                    </p> */}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Thảo luận ban ngày (s)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={600}
                    value={draft.daySpeakingDurationSec || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        daySpeakingDurationSec: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Bỏ phiếu treo cổ (s)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={draft.dayVotingDurationSec || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        dayVotingDurationSec: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Pha Đêm / Sói (s)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={draft.nightStageDurationSec || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        nightStageDurationSec: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Pha Phù Thủy (s)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={draft.witchStageDurationSec || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        witchStageDurationSec: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Bàn bạc tổng kết (s)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    value={draft.postGameDurationSec || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        postGameDurationSec: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <label className="mb-1 block text-xs text-slate-400">
                    Khán giả tối đa (0–10)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={draft.maxSpectators}
                    onChange={(e) => {
                      const val = Math.min(10, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                      setDraft((d) => ({ ...d, maxSpectators: val }));
                    }}
                    className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs text-slate-300">
                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/40 px-3.5 py-2.5">
                  <span>Người chết được nhìn thấy Role người sống</span>
                  <input
                    type="checkbox"
                    checked={draft.revealRolesToDead}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, revealRolesToDead: e.target.checked }))
                    }
                    className="h-4 w-4 accent-indigo-500"
                  />
                </label>
                {draft.hostMode === 'MANUAL_MODERATOR' && (
                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/40 px-3.5 py-2.5">
                    <span>Quản trò đứng ngoài được bật mic ban đêm</span>
                    <input
                      type="checkbox"
                      checked={draft.allowModNightVoice}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, allowModNightVoice: e.target.checked }))
                      }
                      className="h-4 w-4 accent-amber-500"
                    />
                  </label>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, hostMode: 'AUTO_PLAY' }))}
                  className={`rounded-xl border p-3 text-left text-xs transition ${
                    draft.hostMode === 'AUTO_PLAY'
                      ? 'border-indigo-400 bg-indigo-500/15 text-white'
                      : 'border-white/10 bg-slate-950/50 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Quản trò tự động</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, hostMode: 'MANUAL_MODERATOR' }))}
                  className={`rounded-xl border p-3 text-left text-xs transition ${
                    draft.hostMode === 'MANUAL_MODERATOR'
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-slate-950/50 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Quản trò đứng ngoài</div>
                </button>
              </div>

              <RoleDeckConfigurator
                settings={draft}
                onChange={setDraft}
                minPlayersAllowed={Math.max(4, currentSeatCount)}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!rolesValid}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Áp dụng cài đặt</span>
          </button>
        </div>
      </div>
    </div>
  );
}
