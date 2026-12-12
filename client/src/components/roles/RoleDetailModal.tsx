import { useState } from 'react';
import { ArrowLeft, BookOpen, Info, Scale, Sliders, X } from 'lucide-react';
import {
  FACTION_GROUPS,
  ROLE_MAP,
  ROLE_RULE_FIELDS,
  calculateDeckBalanceScore,
  type RoleDefinition,
} from '@shared/index';
import { RoleAvatar } from './RoleAvatar';

interface RoleDetailModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  roleCounts?: Record<string, number>;
  roleRules?: Record<string, boolean | string>;
  singleRole?: RoleDefinition | null;
}

export function RoleDetailModal({
  open,
  onClose,
  title = 'Chi tiết bộ Vai Trò',
  roleCounts,
  roleRules,
  singleRole,
}: RoleDetailModalProps) {
  const [focusedRole, setFocusedRole] = useState<RoleDefinition | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setFocusedRole(null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  if (!open) return null;

  const activeEntries = singleRole
    ? [{ role: singleRole, count: 1 }]
    : Object.entries(roleCounts ?? {})
        .filter(([, count]) => count > 0)
        .map(([roleId, count]) => ({ role: ROLE_MAP[roleId], count }))
        .filter((item): item is { role: RoleDefinition; count: number } => Boolean(item.role));

  const detailRole = singleRole ?? focusedRole;

  const relatedRules = roleRules
    ? ROLE_RULE_FIELDS.filter((f) =>
        detailRole
          ? detailRole.id === f.roleId
          : activeEntries.some((entry) => entry.role.id === f.roleId),
      )
    : [];

  const deckBalance =
    !singleRole && roleCounts ? calculateDeckBalanceScore(roleCounts) : null;

  const detailFaction = detailRole
    ? FACTION_GROUPS.find((g) => g.id === detailRole.factionGroup)
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {focusedRole && !singleRole && (
              <button
                type="button"
                onClick={() => setFocusedRole(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Danh sách</span>
              </button>
            )}
            <BookOpen className="h-5 w-5 text-indigo-400" />
            <h3 className="text-base font-semibold text-white">
              {detailRole ? `Chi tiết: ${detailRole.name}` : title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Chế độ xem chi tiết 1 Role: Hình ảnh chiếm nửa trái (50%), Tên & Mô tả ở nửa phải (50%) */}
        {detailRole ? (
          <div className="grid flex-1 grid-cols-1 overflow-y-auto sm:grid-cols-2">
            {/* Nửa bên trái: Hình ảnh / Icon lớn */}
            <div className="relative min-h-[240px] border-b border-white/10 sm:min-h-[340px] sm:border-b-0 sm:border-r">
              <RoleAvatar roleId={detailRole.id} size="fill" />
            </div>

            {/* Nửa bên phải: Tên, phe, điểm cân bằng & mô tả chi tiết */}
            <div className="flex flex-col justify-between space-y-4 p-6">
              <div className="space-y-3">
                <div>
                  <h4 className="text-xl font-bold text-white">{detailRole.name}</h4>
                  {detailRole.englishName && (
                    <p className="text-xs text-slate-400">{detailRole.englishName}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detailFaction && (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: `${detailFaction.accentColor}22`,
                        color: detailFaction.accentColor,
                      }}
                    >
                      {detailFaction.title}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                      detailRole.balanceScore > 0
                        ? 'bg-sky-500/20 text-sky-300'
                        : detailRole.balanceScore < 0
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-500/20 text-slate-300'
                    }`}
                  >
                    Điểm: {detailRole.balanceScore > 0 ? `+${detailRole.balanceScore}` : detailRole.balanceScore}
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                    Mô tả chức năng
                  </div>
                  <p className="text-sm leading-relaxed text-slate-200">
                    {detailRole.detailedDesc}
                  </p>
                </div>
              </div>

              {relatedRules.length > 0 && roleRules && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Luật biến thể đang áp dụng</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {relatedRules.map((rule) => {
                      const val = roleRules[rule.key] ?? rule.defaultValue;
                      const valLabel =
                        rule.type === 'boolean'
                          ? val
                            ? 'Bật'
                            : 'Tắt'
                          : rule.options?.find((o) => o.value === val)?.label ?? String(val);
                      return (
                        <li key={rule.key} className="flex items-center justify-between gap-2">
                          <span>{rule.label}:</span>
                          <span className="font-semibold text-amber-200">{valLabel}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Chế độ xem danh sách các Role trong phòng: Hình đại diện lớn, tên/điểm/(i) nằm trên ảnh, không mô tả ngắn */
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {deckBalance && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  deckBalance.isBalanced
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  <Scale className="h-4 w-4 shrink-0" />
                  <span>Độ cân bằng bộ bài: {deckBalance.label}</span>
                </div>
                {!deckBalance.isBalanced && (
                  <span className="text-[11px] opacity-90">Ngoài ngưỡng ±5</span>
                )}
              </div>
            )}

            {activeEntries.length === 0 ? (
              <p className="text-center text-sm text-slate-400">Chưa có vai trò nào được chọn.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {activeEntries.map(({ role, count }) => (
                  <div
                    key={role.id}
                    onClick={() => setFocusedRole(role)}
                    className="group relative h-40 cursor-pointer overflow-hidden rounded-2xl border border-white/15 bg-slate-950 transition hover:border-indigo-400/60"
                  >
                    <RoleAvatar roleId={role.id} size="fill" />

                    {/* Góc trên trái: Điểm + Số lượng */}
                    <div className="absolute left-2 top-2 flex items-center gap-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold backdrop-blur-sm ${
                          role.balanceScore > 0
                            ? 'bg-sky-500/30 text-sky-200'
                            : role.balanceScore < 0
                              ? 'bg-rose-500/30 text-rose-200'
                              : 'bg-slate-700/60 text-slate-200'
                        }`}
                      >
                        {role.balanceScore > 0 ? `+${role.balanceScore}` : role.balanceScore}
                      </span>
                      <span className="rounded-md bg-indigo-500/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        x{count}
                      </span>
                    </div>

                    {/* Góc trên phải: Nút (i) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFocusedRole(role);
                      }}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-slate-200 backdrop-blur-sm transition hover:bg-indigo-500 hover:text-white"
                      title="Xem mô tả chi tiết"
                    >
                      <Info className="h-4 w-4" />
                    </button>

                    {/* Đáy ảnh: Tên Role */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pb-2.5 pt-6">
                      <div className="truncate text-xs font-bold text-white">{role.name}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {relatedRules.length > 0 && roleRules && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-amber-300">
                  <Sliders className="h-4 w-4" />
                  <span>Luật biến thể đang áp dụng</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {relatedRules.map((rule) => {
                    const val = roleRules[rule.key] ?? rule.defaultValue;
                    const valLabel =
                      rule.type === 'boolean'
                        ? val
                          ? 'Bật'
                          : 'Tắt'
                        : rule.options?.find((o) => o.value === val)?.label ?? String(val);
                    return (
                      <li key={rule.key} className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">{rule.label}:</span>
                        <span className="font-medium text-amber-200">{valLabel}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
