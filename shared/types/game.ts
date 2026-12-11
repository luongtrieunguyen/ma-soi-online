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
  isAlive: boolean;
  isConnected: boolean;
  isMicOn: boolean;
  micEndsAt: number | null;
  voteCount: number;
  votedForUserId: string | null;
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
  bittenVictimId?: string | null; // Dành riêng cho Phù Thủy
  canUseHeal?: boolean;
  canUsePoison?: boolean;
  actionModes?: Array<{ id: string; label: string; minTargets: number; maxTargets: number }>;
  alreadySubmitted: boolean;
  selectedTargetIds: string[];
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

export interface SanitizedRoomState {
  roomId: string;
  settings: RoomSettings;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  isWaitingManualAdvance: boolean;
  players: RoomPlayerView[];
  myUserId: string;
  myRoleId: string | null;
  myFaction: FactionWinId | null;
  myIsAlive: boolean;
  myIsModerator: boolean;
  myIsSpectator?: boolean;
  nightPrompt: NightActionPrompt | null;
  dayPrompt: DayActionPrompt | null;
  skipSpeakingAgreedUserIds: string[];
  skipSpeakingRequiredCount: number;
  privateNotices: string[];
  seerHistory: Array<{ night: number; targetUserId: string; resultLabel: string }>;
  systemAnnouncements: string[];
  /** Người chết trong đêm vừa qua — dùng cho hiệu ứng thông báo lúc trời sáng */
  recentDeathUserIds?: string[];
  allowedChatChannels: ChatChannelType[];
  viewableChatChannels?: ChatChannelType[];
  moderatorTracker?: ModeratorNightTrackerItem[];
  gameOverSummary?: GameOverSummary;
}
