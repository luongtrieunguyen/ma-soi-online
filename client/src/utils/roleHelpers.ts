import { FACTION_GROUPS, ROLE_MAP, type FactionGroupId, type GamePhase } from '@shared/index';

export function getRoleName(roleId: string | null | undefined): string {
  if (!roleId) return 'Chưa rõ';
  return ROLE_MAP[roleId]?.name ?? roleId;
}

export function getFactionMeta(factionGroup: FactionGroupId) {
  return FACTION_GROUPS.find((g) => g.id === factionGroup);
}

export function getPhaseLabel(phase: GamePhase, dayNumber: number): string {
  switch (phase) {
    case 'LOBBY':
      return 'Phòng chờ';
    case 'ROLE_REVEAL':
      return 'Nhận vai trò';
    case 'NIGHT_SETUP':
      return `Đêm ${dayNumber} · Chuẩn bị`;
    case 'NIGHT_MAIN':
      return `Đêm ${dayNumber} · Màn đêm buông xuống`;
    case 'NIGHT_WITCH':
      return `Đêm ${dayNumber} · Giờ Phù Thủy`;
    case 'MORNING_REVEAL':
      return `Ngày ${dayNumber} · Bình minh`;
    case 'HUNTER_SHOT':
      return `Ngày ${dayNumber} · Phát súng Thợ Săn`;
    case 'DAY_SPEAKING':
      return `Ngày ${dayNumber} · Thảo luận`;
    case 'DAY_VOTING':
      return `Ngày ${dayNumber} · Bỏ phiếu treo cổ`;
    case 'GAME_OVER':
      return 'Tổng kết ván đấu';
  }
}

export function isNightPhaseClient(phase: GamePhase): boolean {
  return phase === 'NIGHT_SETUP' || phase === 'NIGHT_MAIN' || phase === 'NIGHT_WITCH';
}

export function isDayPhaseClient(phase: GamePhase): boolean {
  return (
    phase === 'MORNING_REVEAL' ||
    phase === 'HUNTER_SHOT' ||
    phase === 'DAY_SPEAKING' ||
    phase === 'DAY_VOTING'
  );
}

export function getAvatarGradient(avatarKey: string): string {
  const palette: Record<string, string> = {
    'avatar-1': 'from-indigo-500 to-purple-600',
    'avatar-2': 'from-rose-500 to-orange-500',
    'avatar-3': 'from-emerald-500 to-teal-600',
    'avatar-4': 'from-sky-500 to-blue-600',
    'avatar-5': 'from-amber-500 to-red-500',
    'avatar-6': 'from-fuchsia-500 to-pink-600',
    'avatar-7': 'from-cyan-500 to-indigo-600',
    'avatar-8': 'from-violet-500 to-slate-700',
  };
  return palette[avatarKey] ?? 'from-indigo-500 to-purple-600';
}

export function getFactionWinLabel(faction: string): string {
  switch (faction) {
    case 'VILLAGER':
      return 'Phe Dân Làng';
    case 'WEREWOLF':
      return 'Phe Ma Sói';
    case 'LOVERS':
      return 'Phe Cặp Đôi';
    case 'SOLO':
      return 'Phe Solo / Độc Lập';
    default:
      return 'Hòa';
  }
}
