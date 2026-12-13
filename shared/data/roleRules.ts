import type { RoomSettings } from '../types/game';
import type { RoleRuleField } from '../types/role';

export const ROLE_RULE_FIELDS: RoleRuleField[] = [
  {
    key: 'seer_reveal_mode',
    roleId: 'seer',
    label: 'Chế độ soi của Tiên Tri',
    description: 'Chọn Tiên Tri biết Phe (Thiện/Ác/Solo) hay biết chính xác tên Vai trò.',
    type: 'select',
    defaultValue: 'faction',
    options: [
      { value: 'faction', label: 'Soi ra Phe (Dân / Sói / Độc lập)' },
      { value: 'exact_role', label: 'Soi ra chính xác Tên Role' },
    ],
  },
  {
    key: 'bodyguard_consecutive',
    roleId: 'bodyguard',
    label: 'Bảo Vệ 2 đêm liên tiếp 1 người',
    description: 'Cho phép Bảo Vệ chọn cùng một mục tiêu ở 2 đêm liền kề hay không.',
    type: 'boolean',
    defaultValue: false,
  },
  {
    key: 'bodyguard_self_protect',
    roleId: 'bodyguard',
    label: 'Bảo Vệ được tự bảo vệ mình',
    description: 'Cho phép Bảo Vệ tự chọn chính bản thân vào ban đêm.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'witch_self_heal',
    roleId: 'witch',
    label: 'Phù Thủy được tự cứu mình',
    description: 'Nếu Phù Thủy bị Sói cắn trong đêm, có được dùng bình Cứu cho bản thân không.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'witch_both_potions_one_night',
    roleId: 'witch',
    label: 'Phù Thủy dùng 2 bình trong 1 đêm',
    description: 'Cho phép dùng cả bình Cứu và bình Độc trong cùng một đêm.',
    type: 'boolean',
    defaultValue: false,
  },
  {
    key: 'witch_see_victim_when_empty',
    roleId: 'witch',
    label: 'Biết nạn nhân dù đã hết bình Cứu',
    description: 'Phù Thủy vẫn thấy ai bị Sói cắn dù không còn bình Cứu.',
    type: 'boolean',
    defaultValue: false,
  },
  {
    key: 'witch_overlap_protection',
    roleId: 'witch',
    label: 'Bảo vệ / cứu chung 1 người',
    description:
      'Nếu Bảo Vệ (hoặc chức năng tương tự) bảo vệ đúng người khiến họ không chết, pha Phù Thủy sẽ không hiện người này chết nữa. Bật nếu muốn Phù Thủy vẫn thấy và có thể cứu trùng.',
    type: 'boolean',
    defaultValue: false,
  },
  {
    key: 'cursed_wolf_mode',
    roleId: 'cursed_wolf',
    label: 'Cách chơi Bán Sói / Sói Nguyền',
    description: 'Chuyển hóa khi bị Sói cắn hoặc tự chọn phe ở Đêm 1.',
    type: 'select',
    defaultValue: 'turn_on_bite',
    options: [
      { value: 'turn_on_bite', label: 'Ban đầu là Dân, bị Sói cắn sẽ hóa Sói' },
      { value: 'choose_night_1', label: 'Tự chọn phe Dân hoặc Sói ở Đêm 1' },
    ],
  },
  {
    key: 'hunter_poison_trigger',
    roleId: 'hunter',
    label: 'Thợ Săn bắn khi bị Phù Thủy đầu độc',
    description: 'Nếu Tắt, Thợ Săn chỉ được bắn khi bị Sói cắn hoặc bị treo cổ ban ngày.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'cupid_self_couple',
    roleId: 'cupid',
    label: 'Cupid được tự ghép đôi chính mình',
    description: 'Cho phép Thần Tình Yêu chọn bản thân là 1 trong 2 người của Cặp Đôi.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'cupid_cross_faction_third_party',
    roleId: 'cupid',
    label: 'Cặp đôi khác phe thành Phe Độc Lập',
    description: 'Nếu 1 Dân và 1 Sói yêu nhau, họ tách thành phe riêng thắng khi sống sót cuối cùng.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'cupid_same_faction_third_party',
    roleId: 'cupid',
    label: 'Tạo phe độc lập kể cả khi cùng phe',
    description:
      'Nếu 2 người cùng phe được ghép đôi, họ vẫn tách thành phe Độc Lập riêng và thắng khi là 2 người cuối cùng còn lại trên sân (ván đấu tiếp diễn kể cả khi Sói đông hơn nếu họ chưa chết).',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'elder_lynch_lose_skills',
    roleId: 'elder',
    label: 'Treo cổ Già Làng làm Dân mất skill',
    description: 'Nếu Dân làng bỏ phiếu treo cổ nhầm Già Làng, toàn bộ Phe Dân mất chức năng đặc biệt.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'village_chief_mode',
    roleId: 'village_chief',
    label: 'Quyền lực Trưởng Làng',
    description: 'Cách tính phiếu của Trưởng Làng khi bỏ phiếu treo cổ.',
    type: 'select',
    defaultValue: 'double_vote',
    options: [
      { value: 'double_vote', label: 'Phiếu bầu luôn tính x2' },
      { value: 'tie_breaker', label: 'Phiếu quyết định khi hòa phiếu' },
    ],
  },
  {
    key: 'little_girl_peek_risk',
    roleId: 'little_girl',
    label: 'Cô Bé hé mắt có nguy cơ bị lộ',
    description: 'Khi Cô Bé theo dõi chat Sói từ Đêm 2, có tỉ lệ bị Sói phát hiện.',
    type: 'boolean',
    defaultValue: true,
  },
];

export function getDefaultRoleRules(): Record<string, boolean | string> {
  const defaults: Record<string, boolean | string> = {};
  for (const field of ROLE_RULE_FIELDS) {
    defaults[field.key] = field.defaultValue;
  }
  return defaults;
}

export function createDefaultRoomSettings(): RoomSettings {
  return {
    roomName: 'Làng Ma Sói Mới',
    maxPlayers: 8,
    maxSpectators: 5,
    hostMode: 'AUTO_PLAY',
    micUnlimited: false,
    micDurationSec: 30,
    daySpeakingDurationSec: 150,
    dayVotingDurationSec: 60,
    nightStageDurationSec: 60,
    witchStageDurationSec: 30,
    postGameDurationSec: 90,
    emptyStageDelayMinSec: 4,
    emptyStageDelayMaxSec: 8,
    allowModNightVoice: false,
    revealRolesToDead: false,
    roleCounts: {
      werewolf: 2,
      seer: 1,
      bodyguard: 1,
      witch: 1,
      hunter: 1,
      villager: 2,
    },
    roleRules: getDefaultRoleRules(),
  };
}
