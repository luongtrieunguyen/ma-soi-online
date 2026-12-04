import type {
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

  // Role-specific runtime flags
  votedForUserId: string | null;
  seerHistory: Array<{ night: number; targetUserId: string; resultLabel: string }>;
  nightActionDone: boolean;
  nightSelectedTargets: string[];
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
}

export interface InternalRoomState {
  roomId: string;
  settings: RoomSettings;
  phase: GamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  isWaitingManualAdvance: boolean;
  phaseTimer: NodeJS.Timeout | null;

  players: Map<string, InternalPlayerState>;
  chatMessages: ChatMessage[];
  systemAnnouncements: string[];

  // Runtime match state
  startedAt: string | null;
  pendingWolfVictimId: string | null;
  wolfVotes: Record<string, string>; // wolfUserId -> targetUserId
  wolfDoubleKillTonight: boolean;
  villagerSkillsDisabled: boolean; // Khi Già Làng bị treo cổ
  pendingHunterUserId: string | null;
  gameOverSummary: GameOverSummary | null;
  createdAt: number;
}
