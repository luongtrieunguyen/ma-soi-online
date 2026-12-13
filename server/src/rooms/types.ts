import type {
  MyDeathInfo,
  SeerHistoryEntry,
  ChatMessage,
  FactionWinId,
  GameOverSummary,
  GamePhase,
  NightChatGroupId,
  RoomSettings,
} from '../../../shared/index';

export interface InternalPlayerState {
  userId: string;
  displayName: string;
  avatarKey: string;
  socketId: string | null;
  seatNumber: number;
  isHost: boolean;
  isSpectatorModerator: boolean;
  isSpectator: boolean;
  isBot?: boolean;
  isAlive: boolean;
  isConnected: boolean;
  disconnectTimer: NodeJS.Timeout | null;

  // Voice state
  isMicOn: boolean;
  micEndsAt: number | null;
  micTimer: NodeJS.Timeout | null;

  // Game role & faction state (populated when game starts)
  roleId: string | null;
  originalRoleId: string | null;
  effectiveFaction: FactionWinId | null;
  nightChatGroup: NightChatGroupId | null;

  // Role-specific runtime flags (Wave 1 + Wave 2)
  votedForUserId: string | null;
  seerHistory: SeerHistoryEntry[];
  /** Nguyên nhân chết (null nếu còn sống) — chỉ gửi cho chính người này */
  deathInfo: MyDeathInfo | null;
  privateNotices: string[];
  nightActionDone: boolean;
  nightSelectedTargets: string[];
  nightActionMode: string | null;
  loneWolfHuntTargetId: string | null;
  nightWitchHeal: boolean;
  nightWitchHealTargetId: string | null;
  dayActionUsedToday: boolean;
  roleCharges: Record<string, number>;

  witchHealAvailable: boolean;
  witchPoisonAvailable: boolean;
  protectedLastNightUserId: string | null;
  jailTargetUserId: string | null;
  jailedByUserId: string | null;
  loverPartnerUserId: string | null;
  elderExtraLife: boolean;
  isHypnotized: boolean;
  isSilencedToday: boolean;
  markedTargetUserId: string | null;

  // Wave 2 status flags
  isRevealedPublicly: boolean;
  isNightBlocked: boolean;
  shamanFramedTonight: boolean;
  pendingDelayedDeathNight: number | null;
  dousedByArsonist: boolean;
  bombedExplodesOnNight: number | null;
  isZombie: boolean;
  isCultMember: boolean;
  isBanditAccomplice: boolean;
  illusionedByIllusionist: boolean;
  headhunterTargetUserId: string | null;
  cannibalHungerStacks: number;
  trapTargetUserId: string | null;
  copiedDeadRoleUserId: string | null;
  visitingTargetUserId: string | null; // Kỹ Nữ ngủ nhờ nhà ai đêm nay
}

export interface InternalRoomState {
  roomId: string;
  settings: RoomSettings;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  isWaitingManualAdvance: boolean;
  actionLocked: boolean;
  phaseTimer: NodeJS.Timeout | null;

  players: Map<string, InternalPlayerState>;
  chatMessages: ChatMessage[];
  systemAnnouncements: string[];

  // Runtime match state
  startedAt: string | null;
  pendingWolfVictimId: string | null;
  /** Danh sách nạn nhân chết trực tiếp trong pha chính (hiển thị cho pha Phù Thủy); null nếu chưa tính */
  pendingNightVictimIds: string[] | null;
  wolfVotes: Record<string, string>;
  wolfDoubleKillTonight: boolean;
  villagerSkillsDisabled: boolean;
  pendingHunterUserId: string | null;
  skipSpeakingAgreedUserIds: Set<string>;
  pendingSeatInviteUserIds: Set<string>;
  pendingSeatRequestUserIds: Set<string>;

  // Wave 2 match-level flags
  silverPowderTonight: boolean; // Thợ Rèn bảo vệ cả làng đêm tới
  lynchCancelledToday: boolean; // Người Yêu Hòa Bình / Sói Hòa Bình hủy treo cổ
  lynchProtectedUserId: string | null; // Hoa Bé Con bảo vệ khỏi treo cổ hôm nay
  shadowVoteActiveToday: boolean; // Sói Hắc Ám buff phiếu
  berserkActiveTonight: boolean; // Sói Điên Cuồng xuyên bảo vệ đêm nay
  kittenInfectTonight: boolean; // Sói Mèo Con lây nhiễm nạn nhân đêm nay

  /** Người chết trong đêm vừa qua (để client hiện hiệu ứng thông báo lúc trời sáng) */
  recentDeathUserIds: string[];

  /** Chế độ Phòng Ảo Sandbox của Admin */
  isSandbox?: boolean;
  sandboxViewingNpcId?: string | null;

  gameOverSummary: GameOverSummary | null;
  createdAt: number;
}
