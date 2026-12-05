import { X, BookOpen, Scale, Sliders } from 'lucide-react';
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
  if (!open) return null;

  const activeEntries = singleRole
    ? [{ role: singleRole, count: 1 }]
    : Object.entries(roleCounts ?? {})
        .filter(([, count]) => count > 0)
        .map(([roleId, count]) => ({ role: ROLE_MAP[roleId], count }))
        .filter((item): item is { role: RoleDefinition; count: number } => Boolean(item.role));

  const relatedRules = roleRules
    ? ROLE_RULE_FIELDS.filter((f) =>
        activeEntries.some((entry) => entry.role.id === f.roleId),
      )
    : [];

  const deckBalance =
    !singleRole && roleCounts ? calculateDeckBalanceScore(roleCounts) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-indigo-400" />
            <h3 className="text-lg font-semibold text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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
            activeEntries.map(({ role, count }) => {
              const faction = FACTION_GROUPS.find((g) => g.id === role.factionGroup);
              return (
                <div
                  key={role.id}
                  className="flex gap-4 rounded-xl border border-white/10 bg-slate-950/60 p-4"
                >
                  <RoleAvatar roleId={role.id} size="lg" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-white">{role.name}</span>
                      {role.englishName && (
                        <span className="text-xs text-slate-400">({role.englishName})</span>
                      )}
                      {!singleRole && (
                        <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                          x{count}
                        </span>
                      )}
                      {faction && (
                        <span
                          className="rounded-full px-2 py-0.5 text-xs font-medium"
                          style={{
                            backgroundColor: `${faction.accentColor}20`,
                            color: faction.accentColor,
                          }}
                        >
                          {faction.badge}
                        </span>
                      )}
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                          role.balanceScore > 0
                            ? 'bg-sky-500/20 text-sky-300'
                            : role.balanceScore < 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        Điểm cân bằng: {role.balanceScore > 0 ? `+${role.balanceScore}` : role.balanceScore}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-300">{role.detailedDesc}</p>
                  </div>
                </div>
              );
            })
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
      </div>
    </div>
  );
}
