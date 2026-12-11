import type { FactionGroupMeta, RoleDefinition } from '../../types/role';
import { VILLAGER_ROLES } from './villager';
import { WEREWOLF_ROLES } from './werewolf';
import { SOLO_ROLES } from './solo';
import { RANDOM_SLOT_ROLES, THIRD_PARTY_AND_LOVERS_ROLES } from './thirdParty';

export const FACTION_GROUPS: FactionGroupMeta[] = [
  {
    id: 'villager',
    title: '📖 Phe Dân Làng',
    badge: 'Thiện',
    description: 'Tìm ra và treo cổ toàn bộ Ma Sói cùng các mối đe dọa độc lập.',
    accentColor: '#38bdf8',
  },
  {
    id: 'werewolf',
    title: '🐺 Phe Ma Sói',
    badge: 'Ác',
    description: 'Ban đêm cắn người, ban ngày ẩn mình cho tới khi số Sói >= số Dân.',
    accentColor: '#ef4444',
  },
  {
    id: 'solo',
    title: '🎭 Phe Solo',
    badge: 'Độc lập',
    description: 'Hoạt động riêng lẻ với điều kiện chiến thắng cá nhân.',
    accentColor: '#a855f7',
  },
  {
    id: 'lovers',
    title: '👫 Phe Cặp Đôi',
    badge: 'Cặp đôi',
    description: 'Gắn kết sinh tử bởi Thần Tình Yêu; nếu khác phe sẽ thành phe riêng.',
    accentColor: '#ec4899',
  },
  {
    id: 'third_party',
    title: '🎭 Phe Thứ Ba',
    badge: 'Thứ ba',
    description: 'Các vai trò trung lập có mục tiêu tách biệt khỏi Dân và Sói.',
    accentColor: '#f59e0b',
  },
  {
    id: 'special_random',
    title: '🌀 Phe Đặc Biệt',
    badge: 'Ngẫu nhiên',
    description: 'Các ô thẻ Random (RRV, RSV, RWW, RVT, RK) tự trộn role khi bắt đầu.',
    accentColor: '#10b981',
  },
];

// Role nào chưa có ảnh riêng (PNG) sẽ tự dùng ảnh SVG mặc định: /images/roles/<id>.svg
// (sinh bởi tools/gen_role_svgs.py). Muốn dùng ảnh riêng: thêm PNG + useCustomImage: true.
function withDefaultSvgImage(role: RoleDefinition): RoleDefinition {
  if (role.useCustomImage) return role;
  return { ...role, imagePath: `/images/roles/${role.id}.svg`, useCustomImage: true };
}

export const ROLE_CATALOG: RoleDefinition[] = [
  ...VILLAGER_ROLES,
  ...WEREWOLF_ROLES,
  ...SOLO_ROLES,
  ...THIRD_PARTY_AND_LOVERS_ROLES,
  ...RANDOM_SLOT_ROLES,
].map(withDefaultSvgImage);

export const ROLE_MAP: Record<string, RoleDefinition> = Object.fromEntries(
  ROLE_CATALOG.map((role) => [role.id, role]),
);

export const BALANCE_TOLERANCE = 5;

export type DeckBalanceTone = 'balanced' | 'villager_favored' | 'wolf_favored';

export interface DeckBalanceSummary {
  score: number;
  isBalanced: boolean;
  tone: DeckBalanceTone;
  label: string;
  warningText: string | null;
}

export function calculateDeckBalanceScore(roleCounts: Record<string, number>): DeckBalanceSummary {
  let score = 0;
  for (const [roleId, rawCount] of Object.entries(roleCounts)) {
    const count = Number(rawCount) || 0;
    if (count <= 0) continue;
    const role = ROLE_MAP[roleId];
    if (!role) continue;
    score += role.balanceScore * count;
  }

  const formattedScore = score > 0 ? `+${score}` : `${score}`;
  if (score >= -BALANCE_TOLERANCE && score <= BALANCE_TOLERANCE) {
    return {
      score,
      isBalanced: true,
      tone: 'balanced',
      label: `Cân bằng (${formattedScore})`,
      warningText: null,
    };
  }

  if (score > BALANCE_TOLERANCE) {
    return {
      score,
      isBalanced: false,
      tone: 'villager_favored',
      label: `Lệch Phe Dân (${formattedScore})`,
      warningText: `Tổng điểm cân bằng đang là ${formattedScore} (vượt +${BALANCE_TOLERANCE}). Bộ bài hiện lợi thế lớn cho Phe Dân — hãy thêm Sói/Solo hoặc bớt vai trò thiện mạnh.`,
    };
  }

  return {
    score,
    isBalanced: false,
    tone: 'wolf_favored',
    label: `Lệch Phe Ác/Solo (${formattedScore})`,
    warningText: `Tổng điểm cân bằng đang là ${formattedScore} (dưới -${BALANCE_TOLERANCE}). Bộ bài hiện quá bất lợi cho Phe Dân — hãy bớt Sói/Solo hoặc thêm vai trò hỗ trợ Phe Dân.`,
  };
}

export interface RoomPreset {
  id: string;
  label: string;
  playerCount: number;
  description: string;
  roleCounts: Record<string, number>;
}

export const ROOM_PRESETS: RoomPreset[] = [
  {
    id: 'classic_8',
    label: 'Cơ bản 8 người',
    playerCount: 8,
    description: 'Cân bằng cho người mới: 2 Sói, Tiên Tri, Bảo Vệ, Phù Thủy, Thợ Săn, 2 Dân.',
    roleCounts: {
      werewolf: 2,
      seer: 1,
      bodyguard: 1,
      witch: 1,
      hunter: 1,
      villager: 2,
    },
  },
  {
    id: 'classic_10',
    label: 'Kịch tính 10 người',
    playerCount: 10,
    description: 'Thêm Cupid ghép đôi và Bán Sói tạo biến số giữa trận.',
    roleCounts: {
      werewolf: 2,
      cursed_wolf: 1,
      seer: 1,
      bodyguard: 1,
      witch: 1,
      hunter: 1,
      cupid: 1,
      villager: 2,
    },
  },
  {
    id: 'chaos_12',
    label: 'Hỗn chiến 12 người',
    playerCount: 12,
    description: 'Có Sói Đầu Đàn, Quản Ngục, Kẻ Thổi Sáo/Thằng Ngố và các ô Random.',
    roleCounts: {
      alpha_werewolf: 1,
      werewolf: 1,
      rww: 1,
      seer: 1,
      witch: 1,
      jailer: 1,
      bodyguard: 1,
      rsv: 1,
      rrv: 2,
      pied_piper: 1,
      fool: 1,
    },
  },
];
