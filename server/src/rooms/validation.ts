import { ROLE_MAP, type RoomSettings, getDefaultRoleRules } from '../../../shared/index';

export interface ValidationResult {
  ok: boolean;
  error?: string;
  normalizedSettings?: RoomSettings;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(Math.round(num), min), max);
}

export function countTotalSelectedRoles(roleCounts: Record<string, number>): number {
  let total = 0;
  for (const count of Object.values(roleCounts)) {
    if (Number.isFinite(count) && count > 0) {
      total += Math.floor(count);
    }
  }
  return total;
}

export function validateAndNormalizeRoomSettings(input: Partial<RoomSettings>): ValidationResult {
  const roomName = typeof input.roomName === 'string' ? input.roomName.trim() : '';
  if (roomName.length < 2 || roomName.length > 40) {
    return { ok: false, error: 'Tên phòng phải từ 2 đến 40 ký tự.' };
  }

  const maxPlayers = clampNumber(input.maxPlayers, 4, 24, 8);
  const maxSpectators = clampNumber(input.maxSpectators, 0, 10, 5);
  const hostMode = input.hostMode === 'MANUAL_MODERATOR' ? 'MANUAL_MODERATOR' : 'AUTO_PLAY';
  const micUnlimited = Boolean(input.micUnlimited);

  if (!micUnlimited && input.micDurationSec !== undefined && Number(input.micDurationSec) > 300) {
    return {
      ok: false,
      error: 'Thời gian bật mic tối đa là 300 giây (hoặc bật chế độ Mic vĩnh viễn).',
    };
  }

  const cleanedRoleCounts: Record<string, number> = {};
  if (input.roleCounts && typeof input.roleCounts === 'object') {
    for (const [roleId, rawCount] of Object.entries(input.roleCounts)) {
      const roleDef = ROLE_MAP[roleId];
      if (!roleDef) {
        return { ok: false, error: `Vai trò không hợp lệ: ${roleId}` };
      }
      if (roleId === 'lovers_duo') continue; // Tự sinh bởi Cupid
      const count = Math.floor(Number(rawCount) || 0);
      if (count > 0) {
        cleanedRoleCounts[roleId] = count;
      }
    }
  }

  const totalRoles = countTotalSelectedRoles(cleanedRoleCounts);
  if (totalRoles !== maxPlayers) {
    return {
      ok: false,
      error: `Tổng số vai trò đã chọn (${totalRoles}) phải bằng số người chơi (${maxPlayers}).`,
    };
  }

  const emptyMin = clampNumber(input.emptyStageDelayMinSec, 2, 15, 4);
  const emptyMax = clampNumber(input.emptyStageDelayMaxSec, emptyMin, 25, Math.max(emptyMin, 8));

  const normalizedSettings: RoomSettings = {
    roomName,
    maxPlayers,
    maxSpectators,
    hostMode,
    micUnlimited,
    micDurationSec: clampNumber(input.micDurationSec, 5, 300, 30),
    daySpeakingDurationSec: clampNumber(input.daySpeakingDurationSec, 20, 600, 150),
    dayVotingDurationSec: clampNumber(input.dayVotingDurationSec, 15, 240, 60),
    nightStageDurationSec: clampNumber(input.nightStageDurationSec, 15, 240, 60),
    witchStageDurationSec: clampNumber(input.witchStageDurationSec, 10, 120, 30),
    postGameDurationSec: clampNumber(input.postGameDurationSec, 15, 300, 90),
    emptyStageDelayMinSec: emptyMin,
    emptyStageDelayMaxSec: emptyMax,
    allowModNightVoice: Boolean(input.allowModNightVoice),
    revealRolesToDead: Boolean(input.revealRolesToDead),
    roleCounts: cleanedRoleCounts,
    roleRules: {
      ...getDefaultRoleRules(),
      ...(input.roleRules ?? {}),
    },
  };

  return { ok: true, normalizedSettings };
}
