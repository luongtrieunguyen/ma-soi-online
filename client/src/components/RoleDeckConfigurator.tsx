import { useMemo, useState } from 'react';
import { AlertTriangle, Info, Minus, Plus, Scale, Settings2, Users, Wand2 } from 'lucide-react';
import {
  FACTION_GROUPS,
  ROLE_CATALOG,
  ROLE_RULE_FIELDS,
  ROOM_PRESETS,
  calculateDeckBalanceScore,
  type FactionGroupId,
  type RoleDefinition,
  type RoomSettings,
} from '@shared/index';
import { RoleAvatar } from './RoleAvatar';
import { RoleDetailModal } from './RoleDetailModal';

interface RoleDeckConfiguratorProps {
  settings: RoomSettings;
  onChange: (updater: (prev: RoomSettings) => RoomSettings) => void;
  minPlayersAllowed?: number;
}

export function RoleDeckConfigurator({
  settings,
  onChange,
  minPlayersAllowed = 4,
}: RoleDeckConfiguratorProps) {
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

  const rulesForSelectedRoles = useMemo(() => {
    const selectedIds = new Set(
      Object.entries(settings.roleCounts)
        .filter(([, count]) => count > 0)
        .map(([id]) => id),
    );
    return ROLE_RULE_FIELDS.filter((f) => selectedIds.has(f.roleId));
  }, [settings.roleCounts]);

  const updateRoleCount = (roleId: string, delta: number) => {
    if (roleId === 'lovers_duo') return;
    onChange((prev) => {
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
    const targetCount = Math.max(minPlayersAllowed, preset.playerCount);
    const nextCounts = { ...preset.roleCounts };
    if (targetCount > preset.playerCount) {
      nextCounts.villager = (nextCounts.villager ?? 0) + (targetCount - preset.playerCount);
    }
    onChange((prev) => ({
      ...prev,
      maxPlayers: targetCount,
      roleCounts: nextCounts,
    }));
  };

  const fillRemainingWithVillagers = () => {
    const diff = settings.maxPlayers - totalSelectedRoles;
    if (diff <= 0) return;
    updateRoleCount('villager', diff);
  };

  const isCountMatched = totalSelectedRoles === settings.maxPlayers;
  const balance = useMemo(
    () => calculateDeckBalanceScore(settings.roleCounts),
    [settings.roleCounts],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Users className="h-4 w-4 text-indigo-400" />
          <span>Số người chơi:</span>
          <input
            type="number"
            min={minPlayersAllowed}
            max={24}
            value={settings.maxPlayers}
            onChange={(e) =>
              onChange((s) => ({
                ...s,
                maxPlayers: Math.min(24, Math.max(minPlayersAllowed, Number(e.target.value) || minPlayersAllowed)),
              }))
            }
            className="w-16 rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1 text-center text-xs font-bold text-white outline-none focus:border-indigo-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
              balance.isBalanced
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
            title="Điểm cân bằng mục tiêu trong khoảng -5 đến +5"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{balance.label}</span>
          </span>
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

      {balance.warningText && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{balance.warningText}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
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

      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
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

      <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
        {rolesInActiveGroup.map((role) => {
          const count = settings.roleCounts[role.id] ?? 0;
          const isLoverPassive = role.id === 'lovers_duo';
          return (
            <div
              key={role.id}
              className={`flex flex-col overflow-hidden rounded-2xl border transition ${
                count > 0
                  ? 'border-indigo-400/70 bg-indigo-500/10 shadow-lg shadow-indigo-500/10'
                  : 'border-white/10 bg-slate-950/60'
              }`}
            >
              {/* Khu vực hình đại diện lớn nhất với Điểm, (i) và Tên ngay trên hình ảnh (không có mô tả ngắn) */}
              <div className="relative h-32 w-full overflow-hidden">
                <RoleAvatar roleId={role.id} size="fill" />

                <span
                  className={`absolute left-2 top-2 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold backdrop-blur-sm ${
                    role.balanceScore > 0
                      ? 'bg-sky-500/30 text-sky-200'
                      : role.balanceScore < 0
                        ? 'bg-rose-500/30 text-rose-200'
                        : 'bg-slate-700/70 text-slate-200'
                  }`}
                  title="Điểm cân bằng"
                >
                  {role.balanceScore > 0 ? `+${role.balanceScore}` : role.balanceScore}
                </span>

                <button
                  type="button"
                  onClick={() => setInspectRole(role)}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-slate-200 backdrop-blur-sm transition hover:bg-indigo-500 hover:text-white"
                  title="Xem mô tả chi tiết"
                >
                  <Info className="h-4 w-4" />
                </button>

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2.5 pb-2 pt-6">
                  <div className="truncate text-xs font-bold text-white">{role.name}</div>
                </div>
              </div>

              {/* Chân thẻ: Bộ đếm số lượng */}
              <div className="flex items-center justify-center border-t border-white/10 bg-slate-950/80 px-2.5 py-2">
                {isLoverPassive ? (
                  <span className="rounded-lg bg-pink-500/15 px-2.5 py-1 text-[10px] font-medium text-pink-300">
                    Qua Cupid
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateRoleCount(role.id, -1)}
                      disabled={count === 0}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-200 hover:bg-white/10 disabled:opacity-30"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold text-white">{count}</span>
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
            </div>
          );
        })}
      </div>

      {/* Luật biến thể của các Role đã chọn */}
      <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3.5">
        <button
          type="button"
          onClick={() => setShowAdvancedRules((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-bold text-white">
              Luật biến thể cho các Role đã chọn ({rulesForSelectedRoles.length})
            </span>
          </div>
          <span className="text-xs text-indigo-300">
            {showAdvancedRules ? 'Thu gọn' : 'Mở rộng'}
          </span>
        </button>

        {showAdvancedRules && (
          <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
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
                    className="rounded-lg border border-white/10 bg-slate-900/60 p-2.5 text-xs"
                  >
                    <div className="font-semibold text-white">{field.label}</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{field.description}</p>
                    <div className="mt-1.5">
                      {field.type === 'boolean' ? (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-indigo-200">
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              onChange((s) => ({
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
                            onChange((s) => ({
                              ...s,
                              roleRules: { ...s.roleRules, [field.key]: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none"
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

      <RoleDetailModal
        open={Boolean(inspectRole)}
        onClose={() => setInspectRole(null)}
        title={inspectRole ? `Chi tiết: ${inspectRole.name}` : 'Chi tiết nhân vật'}
        singleRole={inspectRole}
      />
    </div>
  );
}
