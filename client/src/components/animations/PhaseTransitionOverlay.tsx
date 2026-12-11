import { useEffect, useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { PHASE_ANIMATION_MS, type GamePhase, type SanitizedRoomState } from '@shared/index';
import { isNightPhaseClient } from '../../utils/roleHelpers';
import { DaybreakScene } from './DaybreakScene';
import { NightFallScene } from './NightFallScene';
import { PhaseBanner } from './PhaseBanner';
import { RoleDealScene } from './RoleDealScene';

type SceneKind = 'deal' | 'night' | 'morning' | 'speaking' | 'voting';

interface ActiveScene {
  kind: SceneKind;
  key: number;
}

/** Quyết định hiệu ứng nào chạy khi pha đổi từ `prev` sang `next` */
function pickScene(prev: GamePhase, next: GamePhase): SceneKind | null {
  if (next === 'ROLE_REVEAL') return 'deal';
  if (isNightPhaseClient(next) && !isNightPhaseClient(prev)) return 'night';
  if (next === 'MORNING_REVEAL') return 'morning';
  if (next === 'DAY_SPEAKING') return 'speaking';
  if (next === 'DAY_VOTING') return 'voting';
  return null;
}

/** Thời gian tự đóng (ms). Trừ ~500ms cho hiệu ứng mờ dần khi thoát. null = không tự đóng */
const AUTO_CLOSE_MS: Record<SceneKind, number | null> = {
  deal: null, // người chơi bấm "Đã hiểu", hoặc tự đóng khi hết pha ROLE_REVEAL
  night: PHASE_ANIMATION_MS.nightIntro - 500,
  morning: PHASE_ANIMATION_MS.morningReveal - 500,
  speaking: PHASE_ANIMATION_MS.dayAnnounce - 300,
  voting: PHASE_ANIMATION_MS.dayAnnounce - 300,
};

interface PhaseTransitionOverlayProps {
  roomState: SanitizedRoomState;
}

export function PhaseTransitionOverlay({ roomState }: PhaseTransitionOverlayProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [trackedPhase, setTrackedPhase] = useState<GamePhase>(roomState.phase);
  const [scene, setScene] = useState<ActiveScene | null>(null);

  // Phát hiện đổi pha ngay trong lúc render (mẫu "điều chỉnh state khi prop đổi" của React).
  // Lần render đầu (vào phòng / kết nối lại) không chạy hiệu ứng.
  if (trackedPhase !== roomState.phase) {
    const kind = pickScene(trackedPhase, roomState.phase);
    setTrackedPhase(roomState.phase);
    if (kind) {
      setScene((s) => ({ kind, key: (s?.key ?? 0) + 1 }));
    } else if (scene) {
      setScene(null);
    }
  }

  // Tự đóng hiệu ứng sau khoảng thời gian định sẵn
  useEffect(() => {
    if (!scene) return;
    const ms = AUTO_CLOSE_MS[scene.kind];
    if (ms === null) return;
    const t = window.setTimeout(() => setScene(null), ms);
    return () => window.clearTimeout(t);
  }, [scene]);

  const close = () => setScene(null);

  return (
    <AnimatePresence>
      {scene?.kind === 'deal' && (
        <RoleDealScene key={scene.key} roomState={roomState} reduceMotion={reduceMotion} onClose={close} />
      )}
      {scene?.kind === 'night' && (
        <NightFallScene key={scene.key} dayNumber={roomState.dayNumber} reduceMotion={reduceMotion} />
      )}
      {scene?.kind === 'morning' && (
        <DaybreakScene key={scene.key} roomState={roomState} reduceMotion={reduceMotion} />
      )}
      {(scene?.kind === 'speaking' || scene?.kind === 'voting') && (
        <PhaseBanner
          key={scene.key}
          kind={scene.kind}
          reduceMotion={reduceMotion}
          durationSec={
            scene.kind === 'voting'
              ? roomState.settings.dayVotingDurationSec
              : roomState.settings.daySpeakingDurationSec
          }
        />
      )}
    </AnimatePresence>
  );
}
