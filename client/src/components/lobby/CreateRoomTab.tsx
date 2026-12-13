import { useMemo, useState } from 'react';
import { CheckCircle2, Sparkles, Users } from 'lucide-react';
import { createDefaultRoomSettings, type RoomSettings } from '@shared/index';
import { RoleDeckConfigurator } from '../roles/RoleDeckConfigurator';

interface CreateRoomTabProps {
  onCreateRoom: (settings: RoomSettings) => void;
  creating: boolean;
  error: string | null;
}

export function CreateRoomTab({ onCreateRoom, creating, error }: CreateRoomTabProps) {
  const [settings, setSettings] = useState<RoomSettings>(() => createDefaultRoomSettings());

  const totalSelectedRoles = useMemo(
    () =>
      Object.values(settings.roleCounts).reduce(
        (sum, count) => sum + (count > 0 ? count : 0),
        0,
      ),
    [settings.roleCounts],
  );

  const isCountMatched = totalSelectedRoles === settings.maxPlayers;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Cột trái: Thông tin phòng, chế độ Quản trò, Thời gian */}
      <div className="space-y-5 lg:col-span-5">
        <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-5">
          <h2 className="text-base font-bold text-white">1. Thiết lập chung</h2>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">Tên phòng</label>
              <input
                type="text"
                maxLength={40}
                value={settings.roomName}
                onChange={(e) => setSettings((s) => ({ ...s, roomName: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Khán giả tối đa
              </label>
              <input
                type="number"
                min={0}
                max={10}
                value={settings.maxSpectators}
                onChange={(e) => {
                  const val = Math.min(10, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                  setSettings((s) => ({ ...s, maxSpectators: val }));
                }}
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">Thời gian giữ Mic</span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-300">
                <input
                  type="checkbox"
                  checked={settings.micUnlimited}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, micUnlimited: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>Mic vĩnh viễn</span>
              </label>
            </div>
            {!settings.micUnlimited && (
              <div>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={settings.micDurationSec}
                  onChange={(e) => {
                    const val = Math.min(300, Math.max(5, Number(e.target.value) || 5));
                    setSettings((s) => ({ ...s, micDurationSec: val }));
                  }}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                />
                {/* <p className="mt-1 text-[11px] text-slate-400">
                  Giới hạn từ 5 đến tối đa 300 giây (hoặc bật Mic vĩnh viễn ở trên).
                </p> */}
              </div>
            )}
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-slate-400">Chế độ Quản trò</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, hostMode: 'AUTO_PLAY' }))}
                className={`rounded-xl border p-3 text-left transition ${
                  settings.hostMode === 'AUTO_PLAY'
                    ? 'border-indigo-400 bg-indigo-500/15 text-white'
                    : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">Quản trò tự động</div>
                {/* <div className="mt-1 text-[11px] text-slate-400">
                  Hệ thống tự đếm giờ; Chủ phòng được phát bài chơi cùng mọi người.
                </div> */}
              </button>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, hostMode: 'MANUAL_MODERATOR' }))}
                className={`rounded-xl border p-3 text-left transition ${
                  settings.hostMode === 'MANUAL_MODERATOR'
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">Quản trò đứng ngoài</div>
                {/* <div className="mt-1 text-[11px] text-slate-400">
                  Xem toàn bộ role, ai xong việc ban đêm, chat 1vs1 và tự bấm sáng/tối.
                </div> */}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Thảo luận ngày (s)</label>
              <input
                type="number"
                min={20}
                max={600}
                value={settings.daySpeakingDurationSec || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    daySpeakingDurationSec: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                onBlur={() =>
                  setSettings((s) => ({
                    ...s,
                    daySpeakingDurationSec: Math.min(
                      600,
                      Math.max(20, s.daySpeakingDurationSec || 150),
                    ),
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Bỏ phiếu treo cổ (s)</label>
              <input
                type="number"
                min={15}
                max={240}
                value={settings.dayVotingDurationSec || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    dayVotingDurationSec: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                onBlur={() =>
                  setSettings((s) => ({
                    ...s,
                    dayVotingDurationSec: Math.min(
                      240,
                      Math.max(15, s.dayVotingDurationSec || 60),
                    ),
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Pha Chính(s)</label>
              <input
                type="number"
                min={15}
                max={240}
                value={settings.nightStageDurationSec || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    nightStageDurationSec: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                onBlur={() =>
                  setSettings((s) => ({
                    ...s,
                    nightStageDurationSec: Math.min(
                      240,
                      Math.max(15, s.nightStageDurationSec || 60),
                    ),
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Pha Phù Thủy (s)</label>
              <input
                type="number"
                min={10}
                max={120}
                value={settings.witchStageDurationSec || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    witchStageDurationSec: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                onBlur={() =>
                  setSettings((s) => ({
                    ...s,
                    witchStageDurationSec: Math.min(
                      120,
                      Math.max(10, s.witchStageDurationSec || 30),
                    ),
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs text-slate-400">Bàn bạc tổng kết (s)</label>
              <input
                type="number"
                min={15}
                max={300}
                value={settings.postGameDurationSec || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    postGameDurationSec: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                onBlur={() =>
                  setSettings((s) => ({
                    ...s,
                    postGameDurationSec: Math.min(
                      300,
                      Math.max(15, s.postGameDurationSec || 90),
                    ),
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3 text-xs text-slate-300">
            <label className="flex items-center justify-between gap-2">
              <span>Người chết được nhìn thấy Role người sống</span>
              <input
                type="checkbox"
                checked={settings.revealRolesToDead}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, revealRolesToDead: e.target.checked }))
                }
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
            {settings.hostMode === 'MANUAL_MODERATOR' && (
              <label className="flex items-center justify-between gap-2">
                <span>Cho phép Quản trò bật mic nói vào Ban Đêm</span>
                <input
                  type="checkbox"
                  checked={settings.allowModNightVoice}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, allowModNightVoice: e.target.checked }))
                  }
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Cột phải: Chọn bộ Role theo 6 nhóm phe */}
      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">2. Chọn bộ Vai Trò</h2>
            <p className="text-xs text-slate-400">
              Bấm vào <span className="text-indigo-300">(i)</span> để xem mô tả chi tiết từng nhân vật.
            </p>
          </div>

          <RoleDeckConfigurator settings={settings} onChange={setSettings} />

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Users className="h-4 w-4 text-indigo-400" />
              <span>
                {isCountMatched
                  ? 'Bộ vai trò đã khớp số người chơi!'
                  : `Cần chọn đúng ${settings.maxPlayers} vai trò trước khi tạo.`}
              </span>
            </div>
            <button
              type="button"
              disabled={!isCountMatched || creating}
              onClick={() =>
                onCreateRoom({
                  ...settings,
                  daySpeakingDurationSec: Math.min(
                    600,
                    Math.max(20, settings.daySpeakingDurationSec || 150),
                  ),
                  dayVotingDurationSec: Math.min(
                    240,
                    Math.max(15, settings.dayVotingDurationSec || 60),
                  ),
                  nightStageDurationSec: Math.min(
                    240,
                    Math.max(15, settings.nightStageDurationSec || 60),
                  ),
                  witchStageDurationSec: Math.min(
                    120,
                    Math.max(10, settings.witchStageDurationSec || 30),
                  ),
                  postGameDurationSec: Math.min(
                    300,
                    Math.max(15, settings.postGameDurationSec || 30),
                  ),
                })
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isCountMatched ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{creating ? 'Đang tạo phòng...' : 'Tạo Phòng Ngay'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
