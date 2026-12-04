import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Info,
  Minus,
  Plus,
  Settings2,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import {
  FACTION_GROUPS,
  ROLE_CATALOG,
  ROLE_RULE_FIELDS,
  ROOM_PRESETS,
  createDefaultRoomSettings,
  type FactionGroupId,
  type RoleDefinition,
  type RoomSettings,
} from '@shared/index';
import { RoleAvatar } from '../components/RoleAvatar';
import { RoleDetailModal } from '../components/RoleDetailModal';

interface CreateRoomTabProps {
  onCreateRoom: (settings: RoomSettings) => void;
  creating: boolean;
  error: string | null;
}

export function CreateRoomTab({ onCreateRoom, creating, error }: CreateRoomTabProps) {
  const [settings, setSettings] = useState<RoomSettings>(() => createDefaultRoomSettings());
  const [activeFactionTab, setActiveFactionTab] = useState<FactionGroupId>('villager');
  const [inspectRole, setInspectRole] = useState<RoleDefinition | null>(null);
  const [showAdvancedRules, setShowAdvancedRules] = useState(false);

  const totalSelectedRoles = useMemo(
    () =>
      Object.values(settings.roleCounts).reduce(
        (sum, count) => sum + (count > 0 ? count : 0),
        0,
      ),
    [settings.roleCounts],
  );

  const rolesInActiveGroup = useMemo(
    () => ROLE_CATALOG.filter((r) => r.factionGroup === activeFactionTab),
    [activeFactionTab],
  );

  const updateRoleCount = (roleId: string, delta: number) => {
    if (roleId === 'lovers_duo') return;
    setSettings((prev) => {
      const current = prev.roleCounts[roleId] ?? 0;
      const next = Math.max(0, current + delta);
      const nextCounts = { ...prev.roleCounts };
      if (next === 0) {
        delete nextCounts[roleId];
      } else {
        nextCounts[roleId] = next;
      }
      return { ...prev, roleCounts: nextCounts };
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = ROOM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSettings((prev) => ({
      ...prev,
      maxPlayers: preset.playerCount,
      roleCounts: { ...preset.roleCounts },
    }));
  };

  const fillRemainingWithVillagers = () => {
    const diff = settings.maxPlayers - totalSelectedRoles;
    if (diff <= 0) return;
    updateRoleCount('villager', diff);
  };

  const rulesForSelectedRoles = useMemo(() => {
    const selectedIds = new Set(
      Object.entries(settings.roleCounts)
        .filter(([, count]) => count > 0)
        .map(([id]) => id),
    );
    return ROLE_RULE_FIELDS.filter((f) => selectedIds.has(f.roleId));
  }, [settings.roleCounts]);

  const isCountMatched = totalSelectedRoles === settings.maxPlayers;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Cột trái: Thông tin phòng, chế độ Quản trò, Thời gian & Luật biến thể */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-5 space-y-4">
          <h2 className="text-base font-bold text-white">1. Thiết lập chung</h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Tên phòng</label>
            <input
              type="text"
              maxLength={40}
              value={settings.roomName}
              onChange={(e) => setSettings((s) => ({ ...s, roomName: e.target.value }))}
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Số người chơi (4–24)
              </label>
              <input
                type="number"
                min={4}
                max={24}
                value={settings.maxPlayers}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    maxPlayers: Math.min(24, Math.max(4, Number(e.target.value) || 4)),
                  }))
                }
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Giữ Mic tối đa (giây)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={settings.micDurationSec}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    micDurationSec: Math.min(300, Math.max(5, Number(e.target.value) || 30)),
                  }))
                }
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
              />
            </div>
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
                <div className="text-xs font-bold">Tự động + Host chơi</div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Hệ thống tự đếm giờ; Chủ phòng được phát bài chơi cùng mọi người.
                </div>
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
                <div className="mt-1 text-[11px] text-slate-400">
                  Xem toàn bộ role, ai xong việc ban đêm, chat 1vs1 và tự bấm sáng/tối.
                </div>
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
                value={settings.daySpeakingDurationSec}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    daySpeakingDurationSec: Number(e.target.value) || 120,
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
                max={180}
                value={settings.dayVotingDurationSec}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    dayVotingDurationSec: Number(e.target.value) || 45,
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Thao tác đêm (s)</label>
              <input
                type="number"
                min={10}
                max={120}
                value={settings.nightStageDurationSec}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    nightStageDurationSec: Number(e.target.value) || 25,
                  }))
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Bàn bạc tổng kết (s)</label>
              <input
                type="number"
                min={15}
                max={300}
                value={settings.postGameDurationSec}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    postGameDurationSec: Number(e.target.value) || 60,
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

        {/* Tùy chỉnh biến thể cho các Role đặc biệt */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-5">
          <button
            type="button"
            onClick={() => setShowAdvancedRules((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-bold text-white">
                Tùy chỉnh luật biến thể ({rulesForSelectedRoles.length})
              </span>
            </div>
            <span className="text-xs text-indigo-300">
              {showAdvancedRules ? 'Thu gọn' : 'Mở rộng'}
            </span>
          </button>

          {showAdvancedRules && (
            <div className="mt-4 space-y-3 border-t border-white/10 pt-3">
              {rulesForSelectedRoles.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Chưa chọn nhân vật đặc biệt nào có tùy biến luật.
                </p>
              ) : (
                rulesForSelectedRoles.map((field) => {
                  const val = settings.roleRules[field.key] ?? field.defaultValue;
                  return (
                    <div
                      key={field.key}
                      className="rounded-xl border border-white/10 bg-slate-950/50 p-3 text-xs"
                    >
                      <div className="font-semibold text-white">{field.label}</div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{field.description}</p>
                      <div className="mt-2">
                        {field.type === 'boolean' ? (
                          <label className="inline-flex cursor-pointer items-center gap-2 text-indigo-200">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                setSettings((s) => ({
                                  ...s,
                                  roleRules: { ...s.roleRules, [field.key]: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 accent-indigo-500"
                            />
                            <span>{val ? 'Đang bật' : 'Đang tắt'}</span>
                          </label>
                        ) : (
                          <select
                            value={String(val)}
                            onChange={(e) =>
                              setSettings((s) => ({
                                ...s,
                                roleRules: { ...s.roleRules, [field.key]: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none"
                          >
                            {field.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cột phải: Chọn bộ Role theo 6 nhóm phe + Preset */}
      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">2. Chọn bộ Vai Trò (6 Phe Lens Xoắn)</h2>
              <p className="text-xs text-slate-400">
                Bấm vào <span className="text-indigo-300">(i)</span> để xem mô tả chi tiết từng nhân vật.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  isCountMatched
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                Đã chọn: {totalSelectedRoles} / {settings.maxPlayers}
              </span>
              {totalSelectedRoles < settings.maxPlayers && (
                <button
                  type="button"
                  onClick={fillRemainingWithVillagers}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Bù Dân Làng</span>
                </button>
              )}
            </div>
          </div>

          {/* Preset nhanh */}
          <div className="mb-4 flex flex-wrap gap-2">
            {ROOM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-200 transition hover:border-indigo-400/50 hover:text-white"
                title={preset.description}
              >
                ⚡ {preset.label}
              </button>
            ))}
          </div>

          {/* 6 tab phe */}
          <div className="mb-4 flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
            {FACTION_GROUPS.map((group) => {
              const countInGroup = ROLE_CATALOG.filter(
                (r) => r.factionGroup === group.id,
              ).reduce((acc, r) => acc + (settings.roleCounts[r.id] ?? 0), 0);

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setActiveFactionTab(group.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    activeFactionTab === group.id
                      ? 'bg-indigo-500 text-white shadow'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {group.title}
                  {countInGroup > 0 && (
                    <span className="ml-1.5 rounded-full bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {countInGroup}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Danh sách Role thuộc phe đang chọn */}
          <div className="grid max-h-[430px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {rolesInActiveGroup.map((role) => {
              const count = settings.roleCounts[role.id] ?? 0;
              const isLoverPassive = role.id === 'lovers_duo';
              return (
                <div
                  key={role.id}
                  className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 transition ${
                    count > 0
                      ? 'border-indigo-400/50 bg-indigo-500/10'
                      : 'border-white/10 bg-slate-950/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RoleAvatar roleId={role.id} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-white">
                          {role.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInspectRole(role)}
                          className="shrink-0 rounded-full p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-indigo-300"
                          title="Xem mô tả chi tiết"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="line-clamp-1 text-[11px] text-slate-400">{role.shortDesc}</p>
                    </div>
                  </div>

                  {isLoverPassive ? (
                    <span className="shrink-0 rounded-lg bg-pink-500/15 px-2 py-1 text-[10px] font-medium text-pink-300">
                      Qua Cupid
                    </span>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateRoleCount(role.id, -1)}
                        disabled={count === 0}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-200 hover:bg-white/10 disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-white">{count}</span>
                      <button
                        type="button"
                        onClick={() => updateRoleCount(role.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-200 hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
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
              onClick={() => onCreateRoom(settings)}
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

      <RoleDetailModal
        open={Boolean(inspectRole)}
        onClose={() => setInspectRole(null)}
        title={inspectRole ? `Chi tiết: ${inspectRole.name}` : 'Chi tiết nhân vật'}
        singleRole={inspectRole}
      />
    </div>
  );
}
