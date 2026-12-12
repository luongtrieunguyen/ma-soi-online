import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { Skull } from 'lucide-react';
import {
  PHASE_ANIMATION_MS,
  type DeathCause,
  type GamePhase,
  type SanitizedRoomState,
  type SeerVerdict,
} from '@shared/index';
import { isNightPhaseClient } from '../../utils/roleHelpers';
import { DaybreakScene } from './DaybreakScene';
import { DeathScene } from './DeathScene';
import { NightFallScene } from './NightFallScene';
import { PhaseBanner } from './PhaseBanner';
import { RoleDealScene } from './RoleDealScene';
import { SeerOrbEffect, SeerRevealEffect } from './SeerEffects';

/** Các hiệu ứng chạy lần lượt theo hàng đợi (không chồng lên nhau) */
type QueuedScene =
  | { kind: 'deal' }
  | { kind: 'night'; dayNumber: number }
  | { kind: 'morning' }
  | { kind: 'death'; cause: DeathCause; dayNumber: number }
  | { kind: 'seerOrb'; targetUserId: string }
  | { kind: 'seerReveal'; targetUserId: string; verdict: SeerVerdict };

interface QueueItem {
  id: number;
  scene: QueuedScene;
}

type BannerKind = 'speaking' | 'voting';

/** Ảnh chụp các giá trị cần theo dõi để biết khi nào phát hiệu ứng */
interface Tracked {
  phase: GamePhase;
  deathSeq: number | null;
  seerTarget: string | null;
  verdictCount: number;
}

function snapshot(rs: SanitizedRoomState): Tracked {
  const np = rs.nightPrompt;
  return {
    phase: rs.phase,
    deathSeq: rs.myDeath?.seq ?? null,
    seerTarget:
      np && np.roleId === 'seer' && np.alreadySubmitted ? (np.selectedTargetIds[0] ?? null) : null,
    verdictCount: rs.seerHistory.filter((h) => h.verdict).length,
  };
}

/** Thời gian tự đóng (ms); null = cảnh tự gọi onDone hoặc chờ người chơi bấm */
const AUTO_CLOSE_MS: Record<QueuedScene['kind'], number | null> = {
  deal: null,
  night: PHASE_ANIMATION_MS.nightIntro - 500,
  morning: PHASE_ANIMATION_MS.morningReveal - 500,
  death: 9000,
  seerOrb: null,
  seerReveal: null,
};

let nextId = 1;

interface PhaseTransitionOverlayProps {
  roomState: SanitizedRoomState;
}

export function PhaseTransitionOverlay({ roomState }: PhaseTransitionOverlayProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [tracked, setTracked] = useState<Tracked>(() => snapshot(roomState));
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [banner, setBanner] = useState<{ kind: BannerKind; key: number } | null>(null);

  // So sánh với lần trước ngay trong lúc render (mẫu "điều chỉnh state khi prop đổi").
  // Lần render đầu (vào phòng / kết nối lại) không phát hiệu ứng nào.
  const now = snapshot(roomState);
  if (
    now.phase !== tracked.phase ||
    now.deathSeq !== tracked.deathSeq ||
    now.seerTarget !== tracked.seerTarget ||
    now.verdictCount !== tracked.verdictCount
  ) {
    setTracked(now);
    const add: QueuedScene[] = [];
    let phaseScene: QueuedScene | null = null;
    let deathScene: QueuedScene | null = null;

    if (now.phase !== tracked.phase) {
      const prev = tracked.phase;
      const next = now.phase;
      if (next === 'ROLE_REVEAL') phaseScene = { kind: 'deal' };
      else if (isNightPhaseClient(next) && !isNightPhaseClient(prev))
        phaseScene = { kind: 'night', dayNumber: roomState.dayNumber };
      else if (next === 'MORNING_REVEAL') phaseScene = { kind: 'morning' };

      if (next === 'DAY_SPEAKING' || next === 'DAY_VOTING') {
        setBanner((b) => ({ kind: next === 'DAY_VOTING' ? 'voting' : 'speaking', key: (b?.key ?? 0) + 1 }));
      }
    }

    if (now.deathSeq !== null && now.deathSeq !== tracked.deathSeq && roomState.myDeath) {
      deathScene = { kind: 'death', cause: roomState.myDeath.cause, dayNumber: roomState.myDeath.dayNumber };
    }

    // Thứ tự: trời sáng → mình chết → ... ; còn bị treo cổ / bị bắn thì xem cái chết trước rồi mới tới đêm
    if (phaseScene?.kind === 'morning') {
      add.push(phaseScene);
      if (deathScene) add.push(deathScene);
    } else {
      if (deathScene) add.push(deathScene);
      if (phaseScene) add.push(phaseScene);
    }

    if (now.seerTarget && now.seerTarget !== tracked.seerTarget) {
      add.push({ kind: 'seerOrb', targetUserId: now.seerTarget });
    }

    if (now.verdictCount > tracked.verdictCount) {
      const last = [...roomState.seerHistory].reverse().find((h) => h.verdict);
      if (last?.verdict) add.push({ kind: 'seerReveal', targetUserId: last.targetUserId, verdict: last.verdict });
    }

    const leftRoleReveal = tracked.phase === 'ROLE_REVEAL' && now.phase !== 'ROLE_REVEAL';
    if (add.length > 0 || leftRoleReveal) {
      setQueue((q) => [
        ...(leftRoleReveal ? q.filter((i) => i.scene.kind !== 'deal') : q),
        ...add.map((scene) => ({ id: nextId++, scene })),
      ]);
    }
  }

  const current = queue[0] ?? null;

  const finish = useCallback((id: number) => {
    setQueue((q) => q.filter((i) => i.id !== id));
  }, []);
  const currentId = current?.id;
  const finishCurrent = useMemo(
    () => () => {
      if (currentId !== undefined) finish(currentId);
    },
    [currentId, finish],
  );

  // Tự đóng cảnh hiện tại sau thời gian định sẵn
  useEffect(() => {
    if (!current) return;
    const ms = AUTO_CLOSE_MS[current.scene.kind];
    if (ms === null) return;
    const t = window.setTimeout(() => finish(current.id), ms);
    return () => window.clearTimeout(t);
  }, [current, finish]);

  // Banner thảo luận / bỏ phiếu chạy song song, không chặn thao tác
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), PHASE_ANIMATION_MS.dayAnnounce - 300);
    return () => window.clearTimeout(t);
  }, [banner]);

  const scene = current?.scene;
  const canReplayDeath = !roomState.myIsAlive && Boolean(roomState.myDeath) && !current;

  return (
    <>
      <AnimatePresence>
        {current && scene?.kind === 'deal' && (
          <RoleDealScene key={current.id} roomState={roomState} reduceMotion={reduceMotion} onClose={finishCurrent} />
        )}
        {current && scene?.kind === 'night' && (
          <NightFallScene key={current.id} dayNumber={scene.dayNumber} reduceMotion={reduceMotion} />
        )}
        {current && scene?.kind === 'morning' && (
          <DaybreakScene key={current.id} roomState={roomState} reduceMotion={reduceMotion} />
        )}
        {current && scene?.kind === 'death' && (
          <DeathScene
            key={current.id}
            cause={scene.cause}
            dayNumber={scene.dayNumber}
            reduceMotion={reduceMotion}
            onClose={finishCurrent}
          />
        )}
      </AnimatePresence>

      {current && scene?.kind === 'seerOrb' && (
        <SeerOrbEffect
          key={current.id}
          targetUserId={scene.targetUserId}
          reduceMotion={reduceMotion}
          onDone={finishCurrent}
        />
      )}
      {current && scene?.kind === 'seerReveal' && (
        <SeerRevealEffect
          key={current.id}
          targetUserId={scene.targetUserId}
          targetName={roomState.players.find((p) => p.userId === scene.targetUserId)?.displayName ?? '???'}
          verdict={scene.verdict}
          reduceMotion={reduceMotion}
          onDone={finishCurrent}
        />
      )}

      <AnimatePresence>
        {banner && (
          <PhaseBanner
            key={banner.key}
            kind={banner.kind}
            reduceMotion={reduceMotion}
            durationSec={
              banner.kind === 'voting'
                ? roomState.settings.dayVotingDurationSec
                : roomState.settings.daySpeakingDurationSec
            }
          />
        )}
      </AnimatePresence>

      {/* Người chết xem lại nguyên nhân cái chết của mình (chỉ mình họ có dữ liệu này) */}
      {canReplayDeath && roomState.myDeath && (
        <button
          type="button"
          onClick={() => {
            const d = roomState.myDeath!;
            setQueue((q) => [...q, { id: nextId++, scene: { kind: 'death', cause: d.cause, dayNumber: d.dayNumber } }]);
          }}
          className="fixed bottom-4 left-16 z-40 flex h-10 items-center gap-1.5 rounded-full border border-red-400/30 bg-slate-900/85 px-4 text-xs font-semibold text-red-200 shadow-lg backdrop-blur hover:bg-slate-800"
        >
          <Skull className="h-4 w-4" /> Xem nguyên nhân cái chết
        </button>
      )}
    </>
  );
}
