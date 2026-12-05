export type FactionGroupId =
  | 'villager'
  | 'werewolf'
  | 'solo'
  | 'lovers'
  | 'third_party'
  | 'special_random';

export type FactionWinId =
  | 'VILLAGER'
  | 'WEREWOLF'
  | 'LOVERS'
  | 'SOLO'
  | 'NONE';

export type RoleImplementationTier = 'core_wave_1' | 'extended_wave_2' | 'random_slot';

export type NightStagePriority =
  | 'none'
  | 'setup_night_1'
  | 'disrupt_control'
  | 'info_protect'
  | 'attack_kill'
  | 'late_witch';

export type NightChatGroupId =
  | 'werewolf'
  | 'lovers'
  | 'siblings'
  | 'cult'
  | 'zombie';

export interface RoleRuleField {
  key: string;
  roleId: string;
  label: string;
  description: string;
  type: 'boolean' | 'select';
  defaultValue: boolean | string;
  options?: Array<{
    value: string;
    label: string;
    description?: string;
  }>;
}

export interface RoleDefinition {
  id: string;
  name: string;
  englishName?: string;
  factionGroup: FactionGroupId;
  baseWinFaction: FactionWinId;
  shortDesc: string;
  detailedDesc: string;
  imagePath: string;
  useCustomImage?: boolean; // Đặt true khi đã thêm ảnh thật vào client/public/images/roles/
  balanceScore: number; // Dương (+): lợi phe Dân; Âm (-): lợi phe Sói / Solo
  implementationTier: RoleImplementationTier;
  nightStage: NightStagePriority;
  nightOnlyOnFirst?: boolean;
  nightInterval?: number; // e.g., 2 = every 2nd night (White Wolf)
  nightChatGroup?: NightChatGroupId;
  can1v1Night?: boolean;
  randomPoolCategory?: 'rrv' | 'rsv' | 'rww' | 'rvt' | 'rk';
  isRandomSlot?: boolean;
  maxCountHint?: number;
}

export interface FactionGroupMeta {
  id: FactionGroupId;
  title: string;
  badge: string;
  description: string;
  accentColor: string;
}
