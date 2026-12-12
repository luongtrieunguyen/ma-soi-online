import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CircleHelp, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { SeerVerdict } from '@shared/index';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tìm thẻ người chơi (PlayerGrid gắn data-player-card), cuộn tới rồi đo vị trí trên màn hình */
function useCardRect(targetUserId: string, onMissing: () => void): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-player-card="${CSS.escape(targetUserId)}"]`);
    if (!el) {
      const t = window.setTimeout(onMissing, 0);
      return () => window.clearTimeout(t);
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // chờ cuộn xong rồi mới đo
    const t = window.setTimeout(() => {
      const r = el.getBoundingClientRect();
      setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    }, 450);
    return () => window.clearTimeout(t);
  }, [targetUserId, onMissing]);

  return rect;
}

function CrystalOrb({ size = 72 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <radialGradient id="orb-g" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="45%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#312e81" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="44" r="36" fill="url(#orb-g)" />
      <path d="M30 34 Q38 22 52 20" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.8" />
      <path d="M26 82 L74 82 L68 94 L32 94 Z" fill="#a16207" />
    </svg>
  );
}

interface SeerOrbEffectProps {
  targetUserId: string;
  reduceMotion: boolean;
  onDone: () => void;
}

/** Quả cầu chiêm tinh bay từ giữa màn hình vào thẻ của người bị soi */
export function SeerOrbEffect({ targetUserId, reduceMotion, onDone }: SeerOrbEffectProps) {
  const rect = useCardRect(targetUserId, onDone);

  useEffect(() => {
    if (!rect) return;
    const t = window.setTimeout(onDone, reduceMotion ? 900 : 2400);
    return () => window.clearTimeout(t);
  }, [rect, reduceMotion, onDone]);

  if (!rect) return null;
  const orb = 72;
  const startX = window.innerWidth / 2 - orb / 2;
  const startY = window.innerHeight - orb - 40;
  const endX = rect.x + rect.w / 2 - orb / 2;
  const endY = rect.y + rect.h / 2 - orb / 2;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {/* thẻ được soi phát sáng */}
      <motion.div
        className="fixed rounded-2xl border-2 border-sky-300"
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        initial={{ opacity: 0, boxShadow: '0 0 0 0 rgba(56,189,248,0)' }}
        animate={{ opacity: [0, 0, 1, 1, 0], boxShadow: '0 0 40px 8px rgba(56,189,248,0.7)' }}
        transition={{ duration: 2.4, times: [0, 0.45, 0.55, 0.85, 1] }}
      />
      <motion.div
        className="fixed left-0 top-0"
        initial={{ x: startX, y: startY, scale: 1.4, opacity: 0 }}
        animate={
          reduceMotion
            ? { x: endX, y: endY, scale: 0.6, opacity: [1, 0] }
            : {
                // bay theo đường cong: vọt lên rồi lao vào thẻ, nhỏ dần và tan vào tên
                x: [startX, (startX + endX) / 2, endX, endX],
                y: [startY, Math.min(startY, endY) - 120, endY, endY],
                scale: [1.4, 1.1, 0.8, 0.2],
                rotate: [0, 180, 360, 420],
                opacity: [0, 1, 1, 0],
              }
        }
        transition={{ duration: reduceMotion ? 0.6 : 1.6, times: reduceMotion ? undefined : [0, 0.45, 0.85, 1], ease: 'easeInOut' }}
      >
        <div className="drop-shadow-[0_0_24px_rgba(96,165,250,0.9)]">
          <CrystalOrb size={orb} />
        </div>
      </motion.div>
      {/* lấp lánh khi quả cầu chạm thẻ */}
      {!reduceMotion &&
        Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <motion.span
              key={i}
              className="fixed h-2 w-2 rounded-full bg-sky-200"
              style={{ left: rect.x + rect.w / 2, top: rect.y + rect.h / 2 }}
              initial={{ opacity: 0, x: 0, y: 0 }}
              animate={{ opacity: [0, 1, 0], x: Math.cos(a) * 60, y: Math.sin(a) * 40 }}
              transition={{ delay: 1.35, duration: 0.7 }}
            />
          );
        })}
      <motion.p
        className="fixed rounded-lg bg-slate-950/85 px-3 py-1 text-xs font-semibold text-sky-200"
        style={{ left: rect.x + rect.w / 2, top: rect.y - 30, translateX: '-50%' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ delay: 1.3, duration: 1.1 }}
      >
        🔮 Đang soi... kết quả có khi trời sáng
      </motion.p>
    </div>
  );
}

interface SeerRevealEffectProps {
  targetUserId: string;
  targetName: string;
  verdict: SeerVerdict;
  reduceMotion: boolean;
  onDone: () => void;
}

const VERDICT_STYLE: Record<SeerVerdict, { bg: string; text: string }> = {
  wolf: { bg: '#ef4444', text: 'là phe SÓI' },
  villager: { bg: '#22c55e', text: 'là phe DÂN' },
  solo: { bg: '#a855f7', text: 'là phe ĐỘC LẬP' },
};

/** Kết quả soi: 👍 đỏ (Sói) / 👎 xanh lá (Dân) bật lên trên thẻ người bị soi */
export function SeerRevealEffect({ targetUserId, targetName, verdict, reduceMotion, onDone }: SeerRevealEffectProps) {
  const rect = useCardRect(targetUserId, onDone);

  useEffect(() => {
    if (!rect) return;
    const t = window.setTimeout(onDone, 2800);
    return () => window.clearTimeout(t);
  }, [rect, onDone]);

  if (!rect) return null;
  const style = VERDICT_STYLE[verdict];
  const Icon = verdict === 'wolf' ? ThumbsUp : verdict === 'villager' ? ThumbsDown : CircleHelp;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <motion.div
        className="fixed flex h-20 w-20 items-center justify-center rounded-full text-white shadow-2xl"
        style={{ left: cx - 40, top: cy - 40, background: style.bg, boxShadow: `0 0 40px 6px ${style.bg}` }}
        initial={{ scale: 0, rotate: -30, opacity: 0 }}
        animate={{
          scale: reduceMotion ? 1 : [0, 1.4, 1, 1, 0.4],
          rotate: reduceMotion ? 0 : [-30, 10, 0, 0, 0],
          opacity: [0, 1, 1, 1, 0],
        }}
        transition={{ duration: 2.6, times: [0, 0.15, 0.25, 0.85, 1] }}
      >
        <Icon className="h-10 w-10" strokeWidth={2.5} />
      </motion.div>
      <motion.p
        className="fixed whitespace-nowrap rounded-xl px-4 py-1.5 text-sm font-bold text-white"
        style={{ left: cx, top: cy + 50, translateX: '-50%', background: style.bg }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: [0, 1, 1, 0], y: 0 }}
        transition={{ delay: 0.3, duration: 2.3, times: [0, 0.15, 0.85, 1] }}
      >
        🔮 {targetName} {style.text}
      </motion.p>
    </div>
  );
}
