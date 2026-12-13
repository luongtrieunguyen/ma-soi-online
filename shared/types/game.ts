import type { FactionWinId, NightChatGroupId } from './role';

export type HostMode = 'AUTO_PLAY' | 'MANUAL_MODERATOR';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT_SETUP'
  | 'NIGHT_MAIN'
  | 'NIGHT_WITCH'
  | 'MORNING_REVEAL'
  | 'HUNTER_SHOT'
  | 'DAY_SPEAKING'
  | 'DAY_VOTING'
  | 'GAME_OVER';

/** Nguyên nhân tử vong (server ghi lại, chỉ gửi cho chính người chết) */
export type DeathCause =
  | 'wolf_bite'
  | 'witch_poison'
  | 'hunter_shot'
  | 'lynch'
  | 'lone_wolf'
  | 'lover_suicide'
  | 'jailer_execute'
  | 'priest_water'
  | 'gunner_shot'
  | 'solo_kill'
  | 'trap_kill'
  | 'revenge_link'
  | 'delayed_effect';

export interface MyDeathInfo {
  cause: DeathCause;
  dayNumber: number;
  /** Mã duy nhất cho mỗi lần chết — client dùng để biết khi nào cần phát hiệu ứng */
  seq: number;
}

/** Kết quả soi của Tiên Tri: wolf = phe Sói, villager = phe Dân */
export type SeerVerdict = 'wolf' | 'villager';

export interface SeerHistoryEntry {
  night: number;
  targetUserId: string;
  resultLabel: string;
  verdict?: SeerVerdict;
}

export type ChatChannelType =
  | 'public'
  | 'werewolf'
  | 'night_group'
  | 'dm_role'
  | 'dm_mod'
  | 'dead';

export interface RoomSettings {
  roomName: string;
  maxPlayers: number;
  maxSpectators: number; // Số lượng khán giả tối đa (0-10)
  hostMode: HostMode;
  micUnlimited: boolean; // true = bật mic vĩnh viễn không tự ngắt theo giờ
  micDurationSec: number; // Thời gian giữ mic tối đa (5-300 giây) khi micUnlimited = false
  daySpeakingDurationSec: number;
  dayVotingDurationSec: number;
  nightStageDurationSec: number;
  witchStageDurationSec: number;
  postGameDurationSec: number; // Thời gian bàn bạc thảo luận sau khi kết thúc ván
  emptyStageDelayMinSec: number; // Thời gian chờ ngẫu nhiên tối thiểu khi stage đêm không còn ai
  emptyStageDelayMaxSec: number; // Thời gian chờ ngẫu nhiên tối đa khi stage đêm không còn ai
  allowModNightVoice: boolean; // Quản trò đứng ngoài có được bật mic ban đêm không
  revealRolesToDead: boolean; // Người chết có thấy role người sống không
  roleCounts: Record<string, number>;
  roleRules: Record<string, boolean | string>;
}

export interface PublicRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  hostMode: HostMode;
  currentPlayers: number;
  maxPlayers: number;
  spectatorCount?: number;
  maxSpectators?: number;
  isSandbox?: boolean;
  phase: GamePhase;
  roleCounts: Record<string, number>;
  roleRules: Record<string, boolean | string>;
}

export interface RoomPlayerView {
  userId: string;
  displayName: string;
  avatarKey: string;
  seatNumber: number;
  isHost: boolean;
  isSpectatorModerator: boolean;
  isSpectator?: boolean;
  isBot?: boolean;
  isAlive: boolean;
  isConnected: boolean;
  isMicOn: boolean;
  micEndsAt: number | null;
  voteCount: number;
  votedForUserId: string | null;
  wolfVoteCount?: number; // Chỉ bầy Sói và Quản trò thấy vào ban đêm
  // Các trường nhạy cảm chỉ được server điền nếu người xem có quyền
  revealedRoleId?: string;
  isWolfTeammate?: boolean;
  isLoverPartner?: boolean;
  nightActionDone?: boolean; // Chỉ Quản trò đứng ngoài thấy vào ban đêm
  nightTargetLabel?: string; // Chỉ Quản trò đứng ngoài thấy
}

export interface ChatMessage {
  id: string;
  channel: ChatChannelType;
  senderUserId: string;
  senderLabel: string; // Có thể là tên thật, "Quản Ngục", hoặc "Quản Trò"
  targetUserId?: string; // Dùng cho 1vs1 (dm_role / dm_mod)
  nightGroup?: NightChatGroupId;
  content: string;
  createdAt: number;
  isSystem?: boolean;
  senderIsSpectator?: boolean;
}

export interface NightActionPrompt {
  roleId: string;
  title: string;
  instruction: string;
  actionType:
    | 'select_one'
    | 'select_two'
    | 'witch_decision'
    | 'choose_faction'
    | 'wolf_vote'
    | 'skip_only';
  validTargetIds: string[];
  bittenVictimId?: string | null; // Dành riêng cho Phù Thủy (nạn nhân đầu tiên)
  bittenVictimIds?: string[]; // Toàn bộ nạn nhân chết trực tiếp trong pha chính
  healableVictimIds?: string[]; // Danh sách nạn nhân Phù Thủy được phép cứu
  canUseHeal?: boolean;
  canUsePoison?: boolean;
  actionModes?: Array<{
    id: string;
    label: string;
    minTargets: number;
    maxTargets: number;
    validTargetIds?: string[];
  }>;
  loneWolfBitePoolIds?: string[];
  loneWolfHuntPoolIds?: string[];
  alreadySubmitted: boolean;
  selectedTargetIds: string[];
  selectedActionMode?: string | null;
  loneWolfHuntTargetId?: string | null;
  witchHealSelected?: boolean;
  witchHealTargetId?: string | null;
  chosenFaction?: FactionWinId | null;
}

export interface DayActionPrompt {
  roleId: string;
  title: string;
  instruction: string;
  actionKind: 'select_target' | 'activate_self';
  chargesLeft: number;
  validTargetIds: string[];
  alreadyUsedToday: boolean;
}

export interface ModeratorNightTrackerItem {
  userId: string;
  displayName: string;
  roleId: string;
  hasNightActionNow: boolean;
  isDone: boolean;
  selectedSummary: string;
}

export interface GameOverSummary {
  winningFaction: FactionWinId;
  reason: string;
  winnerUserIds: string[];
  rankDeltas: Record<string, number>;
  revealedRoles: Record<string, string>;
}

export interface SandboxNpcSummary {
  userId: string;
  displayName: string;
  seatNumber: number;
  roleId: string | null;
  isAlive: boolean;
  hasNightActionNow: boolean;
  nightActionDone: boolean;
  votedForUserId: string | null;
}

export interface SanitizedRoomState {
  roomId: string;
  settings: RoomSettings;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  isWaitingManualAdvance: boolean;
  /** True trong vài giây cuối pha chọn để khóa lựa chọn và phát hiệu ứng hành động */
  actionLocked?: boolean;
  players: RoomPlayerView[];
  myUserId: string;
  myRoleId: string | null;
  myFaction: FactionWinId | null;
  myIsAlive: boolean;
  myIsModerator: boolean;
  myIsSpectator?: boolean;
  /** Danh sách ID khán giả đang được chủ phòng mời lên ghế chơi */
  pendingSeatInviteUserIds?: string[];
  /** Danh sách ID khán giả đang xin lên ghế chơi */
  pendingSeatRequestUserIds?: string[];
  nightPrompt: NightActionPrompt | null;
  dayPrompt: DayActionPrompt | null;
  skipSpeakingAgreedUserIds: string[];
  skipSpeakingRequiredCount: number;
  privateNotices: string[];
  seerHistory: SeerHistoryEntry[];
  /** Chỉ có khi người xem đã chết: nguyên nhân cái chết của chính họ */
  myDeath?: MyDeathInfo;
  systemAnnouncements: string[];
  /** Người chết trong đêm vừa qua — dùng cho hiệu ứng thông báo lúc trời sáng */
  recentDeathUserIds?: string[];
  allowedChatChannels: ChatChannelType[];
  viewableChatChannels?: ChatChannelType[];
  moderatorTracker?: ModeratorNightTrackerItem[];
  gameOverSummary?: GameOverSummary;
  isSandbox?: boolean;
  sandboxViewingNpcId?: string | null;
  sandboxPerspectiveState?: SanitizedRoomState | null;
  sandboxNpcs?: SandboxNpcSummary[];
  sandboxActionEffects?: Array<{
    kind: 'seer' | 'hunter' | 'witch_heal' | 'witch_poison' | 'bodyguard' | 'werewolf';
    targetUserId: string;
  }>;
  wolfPackLockedVictimId?: string | null;
}
