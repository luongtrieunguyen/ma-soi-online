import type { RoleDefinition } from '../../types/role';

export const THIRD_PARTY_AND_LOVERS_ROLES: RoleDefinition[] = [
  {
    id: 'lovers_duo',
    name: 'Cặp Đôi (Lovers)',
    englishName: 'The Lovers',
    factionGroup: 'lovers',
    baseWinFaction: 'LOVERS',
    shortDesc: 'Trạng thái do Thần Tình Yêu ghép đôi; sinh tử có nhau.',
    detailedDesc:
      'Không phát trực tiếp như lá bài lẻ mà được Thần Tình Yêu (Cupid) tạo thành ở Đêm 1. Hai người yêu nhau có kênh chat đêm riêng; nếu 1 người chết, người kia tự vẫn theo. Nếu khác phe (1 Dân - 1 Sói/Solo), họ tách thành Phe Cặp Đôi độc lập.',
    imagePath: '/images/roles/lovers_duo.png',
    balanceScore: 0,
    implementationTier: 'core_wave_1',
    nightStage: 'none',
    nightChatGroup: 'lovers',
    maxCountHint: 0, // Tự hình thành qua Cupid
  },
  {
    id: 'third_party_rebel',
    name: 'Kẻ Phản Loạn / Phe Thứ Ba',
    englishName: 'Third Party Agent',
    factionGroup: 'third_party',
    baseWinFaction: 'SOLO',
    shortDesc: 'Nhóm nhân vật đứng ngoài cuộc chiến Dân - Sói với điều kiện thắng riêng.',
    detailedDesc:
      'Đại diện cho thế lực Thứ Ba trung lập trên bàn chơi, không phục vụ Phe Dân cũng không phục vụ Phe Sói (tương tác linh hoạt theo cài đặt Quản trò).',
    imagePath: '/images/roles/third_party_rebel.png',
    balanceScore: -3,
    implementationTier: 'extended_wave_2',
    nightStage: 'none',
  },
];

export const RANDOM_SLOT_ROLES: RoleDefinition[] = [
  {
    id: 'rrv',
    name: 'Dân Thường Ngẫu Nhiên (RRV)',
    englishName: 'Random Regular Villager',
    factionGroup: 'special_random',
    baseWinFaction: 'VILLAGER',
    shortDesc: 'Tự động bốc ngẫu nhiên 1 vai trò Dân hỗ trợ/thường khi vào trận.',
    detailedDesc:
      'Ô bài ngẫu nhiên giúp ván đấu khó đoán hơn: khi bắt đầu, hệ thống tự chọn ngẫu nhiên 1 nhân vật thuộc nhóm Dân Làng Thường/Hỗ Trợ (Dân, Bảo vệ, Bác sĩ, Bà già khó tính, Hoa bé con...).',
    imagePath: '/images/roles/rrv.png',
    balanceScore: 2,
    implementationTier: 'random_slot',
    nightStage: 'none',
    isRandomSlot: true,
  },
  {
    id: 'rsv',
    name: 'Dân Mạnh Ngẫu Nhiên (RSV)',
    englishName: 'Random Strong Villager',
    factionGroup: 'special_random',
    baseWinFaction: 'VILLAGER',
    shortDesc: 'Tự động bốc ngẫu nhiên 1 vai trò Dân chủ lực mạnh khi vào trận.',
    detailedDesc:
      'Ô bài ngẫu nhiên chọn 1 nhân vật mạnh thuộc Phe Dân Làng (Tiên Tri, Phù Thủy, Thợ Săn, Quản Ngục, Thám Tử, Xạ Thủ...).',
    imagePath: '/images/roles/rsv.png',
    balanceScore: 4,
    implementationTier: 'random_slot',
    nightStage: 'none',
    isRandomSlot: true,
  },
  {
    id: 'rww',
    name: 'Ma Sói Ngẫu Nhiên (RWW)',
    englishName: 'Random Werewolf',
    factionGroup: 'special_random',
    baseWinFaction: 'WEREWOLF',
    shortDesc: 'Tự động bốc ngẫu nhiên 1 biến thể Ma Sói khi vào trận.',
    detailedDesc:
      'Ô bài ngẫu nhiên chọn 1 biến thể thuộc Phe Ma Sói (Sói Thường, Sói Đầu Đàn, Sói Con, Sói Ác Mộng, Sói Tiên Tri...) khiến Phe Dân không đoán chắc kỹ năng bầy Sói.',
    imagePath: '/images/roles/rww.png',
    balanceScore: -8,
    implementationTier: 'random_slot',
    nightStage: 'none',
    isRandomSlot: true,
  },
  {
    id: 'rvt',
    name: 'Bỏ Phiếu Ngẫu Nhiên (RVT)',
    englishName: 'Random Voting Role',
    factionGroup: 'special_random',
    baseWinFaction: 'SOLO',
    shortDesc: 'Tự động bốc ngẫu nhiên Thằng Ngố hoặc Thợ Săn Người.',
    detailedDesc:
      'Ô bài ngẫu nhiên tạo biến số cho phiên bỏ phiếu ban ngày: có thể ra Thằng Ngố (Kẻ Chán Đời) hoặc Thợ Săn Người.',
    imagePath: '/images/roles/rvt.png',
    balanceScore: -2,
    implementationTier: 'random_slot',
    nightStage: 'none',
    isRandomSlot: true,
  },
  {
    id: 'rk',
    name: 'Sát Thủ Ngẫu Nhiên (RK)',
    englishName: 'Random Killer',
    factionGroup: 'special_random',
    baseWinFaction: 'SOLO',
    shortDesc: 'Tự động bốc ngẫu nhiên 1 vai trò Sát Thủ Phe Solo.',
    detailedDesc:
      'Ô bài ngẫu nhiên chọn 1 nhân vật sát thủ độc lập Phe Solo (Sói Trắng, Sát Nhân Hàng Loạt, Kẻ Phóng Hỏa, Kẻ Đặt Bom, Tin Tặc, Xác Sống...).',
    imagePath: '/images/roles/rk.png',
    balanceScore: -5,
    implementationTier: 'random_slot',
    nightStage: 'none',
    isRandomSlot: true,
  },
];
