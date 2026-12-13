import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import type { SeerVerdict } from '@shared/index';

export type RoleActionEffectKind =
  | 'seer'
  | 'hunter'
  | 'witch_heal'
  | 'witch_poison'
  | 'bodyguard'
  | 'werewolf';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tìm thẻ người chơi (PlayerGrid gắn data-player-card), cuộn tới rồi đo vị trí trên màn hình */
function useCardRect(
  targetUserId: string,
  onMissing: () => void,
  shouldScroll = true,
): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-player-card="${CSS.escape(targetUserId)}"]`);
    if (!el) {
      const t = window.setTimeout(onMissing, 0);
      return () => window.clearTimeout(t);
    }
    if (shouldScroll) {
      el.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    }
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    const t = window.setTimeout(measure, 100);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [targetUserId, onMissing, shouldScroll]);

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

function CrosshairScope({ size = 76 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <circle cx="50" cy="50" r="36" fill="rgba(225,29,72,0.12)" stroke="#fb7185" strokeWidth="4" />
      <circle cx="50" cy="50" r="22" fill="none" stroke="#f43f5e" strokeWidth="2.5" strokeDasharray="6 4" />
      <line x1="50" y1="4" x2="50" y2="30" stroke="#ffe4e6" strokeWidth="4" strokeLinecap="round" />
      <line x1="50" y1="70" x2="50" y2="96" stroke="#ffe4e6" strokeWidth="4" strokeLinecap="round" />
      <line x1="4" y1="50" x2="30" y2="50" stroke="#ffe4e6" strokeWidth="4" strokeLinecap="round" />
      <line x1="70" y1="50" x2="96" y2="50" stroke="#ffe4e6" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="50" r="6" fill="#f43f5e" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

function PotionFlask({
  variant,
  size = 74,
}: {
  variant: 'blue' | 'green';
  size?: number;
}) {
  const isBlue = variant === 'blue';
  const topColor = isBlue ? '#60a5fa' : '#4ade80';
  const bottomColor = isBlue ? '#1d4ed8' : '#15803d';
  const highlight = isBlue ? '#dbeafe' : '#dcfce7';
  const gradId = isBlue ? 'potion-blue-g' : 'potion-green-g';

  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="100%" stopColor={bottomColor} />
        </linearGradient>
      </defs>
      {/* nút bần */}
      <rect x="40" y="8" width="20" height="12" rx="3" fill="#b45309" stroke="#fde68a" strokeWidth="1.5" />
      {/* cổ bình */}
      <rect x="38" y="20" width="24" height="14" rx="4" fill="rgba(255,255,255,0.22)" stroke="#e2e8f0" strokeWidth="2.5" />
      {/* thân bình thủy tinh */}
      <path
        d="M38 34 L20 62 Q16 74 24 84 Q34 92 50 92 Q66 92 76 84 Q84 74 80 62 L62 34 Z"
        fill="rgba(15,23,42,0.45)"
        stroke="#e2e8f0"
        strokeWidth="3"
      />
      {/* dung dịch thuốc bên trong */}
      <path
        d="M27 56 L22 65 Q19 74 26 82 Q35 89 50 89 Q65 89 74 82 Q81 74 78 65 L73 56 Q60 52 50 56 Q40 60 27 56 Z"
        fill={`url(#${gradId})`}
      />
      {/* ánh sáng + bọt khí */}
      <circle cx="38" cy="70" r="3.5" fill={highlight} opacity="0.85" />
      <circle cx="56" cy="76" r="2.5" fill={highlight} opacity="0.75" />
      <path d="M32 50 L27 64" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      {!isBlue && (
        <text x="50" y="74" textAnchor="middle" fontSize="18" fill="#ecfdf5">
          ☠
        </text>
      )}
    </svg>
  );
}

function GuardShield({ size = 74 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <linearGradient id="shield-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <path
        d="M50 8 L86 22 V50 C86 72 68 86 50 94 C32 86 14 72 14 50 V22 Z"
        fill="url(#shield-g)"
        stroke="#fef08a"
        strokeWidth="4"
      />
      <path
        d="M50 22 V78 M32 48 H68"
        stroke="#ffffff"
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  );
}

function WolfClawSlash({ size = 76 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <linearGradient id="claw-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fecaca" />
          <stop offset="45%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
      </defs>
      <path d="M16 26 Q42 42 74 84 Q45 50 12 34 Z" fill="url(#claw-g)" />
      <path d="M30 14 Q56 34 86 72 Q58 42 24 22 Z" fill="url(#claw-g)" />
      <path d="M46 8 Q70 28 92 56 Q68 36 40 16 Z" fill="url(#claw-g)" />
      <path d="M18 30 Q44 46 68 78" stroke="#fee2e2" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.85" />
      <path d="M32 18 Q56 36 80 66" stroke="#fee2e2" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.85" />
    </svg>
  );
}

interface EffectVisualConfig {
  borderClass: string;
  glowShadow: string;
  dropShadowClass: string;
  sparkleClass: string;
  captionClass: string;
  caption: string;
  spinOnFlight: boolean;
  renderIcon: (size: number) => ReactNode;
}

const EFFECT_CONFIG: Record<RoleActionEffectKind, EffectVisualConfig> = {
  seer: {
    borderClass: 'border-sky-300',
    glowShadow: '0 0 40px 8px rgba(56,189,248,0.7)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(96,165,250,0.9)]',
    sparkleClass: 'bg-sky-200',
    captionClass: 'text-sky-200',
    caption: '🔮 Đang soi... kết quả có khi trời sáng',
    spinOnFlight: true,
    renderIcon: (size) => <CrystalOrb size={size} />,
  },
  hunter: {
    borderClass: 'border-rose-400',
    glowShadow: '0 0 40px 8px rgba(244,63,94,0.75)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(244,63,94,0.9)]',
    sparkleClass: 'bg-rose-300',
    captionClass: 'text-rose-200',
    caption: '🎯 Đã khóa mục tiêu ngắm bắn!',
    spinOnFlight: false,
    renderIcon: (size) => <CrosshairScope size={size} />,
  },
  witch_heal: {
    borderClass: 'border-blue-400',
    glowShadow: '0 0 40px 8px rgba(59,130,246,0.75)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(96,165,250,0.9)]',
    sparkleClass: 'bg-blue-200',
    captionClass: 'text-blue-200',
    caption: '🧪 Đã dùng Bình Cứu cho mục tiêu!',
    spinOnFlight: true,
    renderIcon: (size) => <PotionFlask variant="blue" size={size} />,
  },
  witch_poison: {
    borderClass: 'border-emerald-400',
    glowShadow: '0 0 40px 8px rgba(34,197,94,0.8)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(74,222,128,0.95)]',
    sparkleClass: 'bg-emerald-300',
    captionClass: 'text-emerald-200',
    caption: '☠️ Đã quăng Bình Độc vào mục tiêu!',
    spinOnFlight: true,
    renderIcon: (size) => <PotionFlask variant="green" size={size} />,
  },
  bodyguard: {
    borderClass: 'border-amber-300',
    glowShadow: '0 0 40px 8px rgba(251,191,36,0.75)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(251,191,36,0.9)]',
    sparkleClass: 'bg-amber-200',
    captionClass: 'text-amber-200',
    caption: '🛡️ Đã che chắn bảo vệ mục tiêu!',
    spinOnFlight: false,
    renderIcon: (size) => <GuardShield size={size} />,
  },
  werewolf: {
    borderClass: 'border-red-500',
    glowShadow: '0 0 42px 10px rgba(239,68,68,0.8)',
    dropShadowClass: 'drop-shadow-[0_0_24px_rgba(239,68,68,0.95)]',
    sparkleClass: 'bg-red-400',
    captionClass: 'text-red-200',
    caption: '🐺 Đã đánh dấu cắn mục tiêu!',
    spinOnFlight: false,
    renderIcon: (size) => <WolfClawSlash size={size} />,
  },
};

export interface RoleTargetEffectProps {
  kind: RoleActionEffectKind;
  targetUserId: string;
  reduceMotion: boolean;
  shouldScroll?: boolean;
  onDone: () => void;
}

/** Hiệu ứng chung: biểu tượng kỹ năng bay từ giữa dưới màn hình vào thẻ người chơi được chọn */
export function RoleTargetEffect({
  kind,
  targetUserId,
  reduceMotion,
  shouldScroll = true,
  onDone,
}: RoleTargetEffectProps) {
  const rect = useCardRect(targetUserId, onDone, shouldScroll);
  const cfg = EFFECT_CONFIG[kind];

  useEffect(() => {
    if (!rect) return;
    const t = window.setTimeout(onDone, reduceMotion ? 850 : 2050);
    return () => window.clearTimeout(t);
  }, [rect, reduceMotion, onDone]);

  if (!rect) return null;
  const iconSize = 74;
  const startX = window.innerWidth / 2 - iconSize / 2;
  const startY = window.innerHeight - iconSize - 40;
  const endX = rect.x + rect.w / 2 - iconSize / 2;
  const endY = rect.y + rect.h / 2 - iconSize / 2;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {/* Viền phát sáng trên thẻ mục tiêu */}
      <motion.div
        className={`fixed rounded-2xl border-2 ${cfg.borderClass}`}
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        initial={{ opacity: 0, boxShadow: '0 0 0 0 rgba(0,0,0,0)' }}
        animate={{ opacity: [0, 0, 1, 1, 0], boxShadow: cfg.glowShadow }}
        transition={{ duration: 2.2, times: [0, 0.4, 0.55, 0.85, 1] }}
      />

      {/* Biểu tượng bay theo đường cong vào thẻ */}
      <motion.div
        className="fixed left-0 top-0"
        initial={{ x: startX, y: startY, scale: 1.35, opacity: 0 }}
        animate={
          reduceMotion
            ? { x: endX, y: endY, scale: 0.7, opacity: [1, 0] }
            : {
                x: [startX, (startX + endX) / 2, endX, endX],
                y: [startY, Math.min(startY, endY) - 120, endY, endY],
                scale: [1.35, 1.1, 0.9, 0.25],
                rotate: cfg.spinOnFlight ? [0, 180, 360, 420] : [0, -10, 0, 0],
                opacity: [0, 1, 1, 0],
              }
        }
        transition={{
          duration: reduceMotion ? 0.6 : 1.55,
          times: reduceMotion ? undefined : [0, 0.45, 0.85, 1],
          ease: 'easeInOut',
        }}
      >
        <div className={cfg.dropShadowClass}>{cfg.renderIcon(iconSize)}</div>
      </motion.div>

      {/* Tia lấp lánh khi chạm thẻ */}
      {!reduceMotion &&
        Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <motion.span
              key={i}
              className={`fixed h-2 w-2 rounded-full ${cfg.sparkleClass}`}
              style={{ left: rect.x + rect.w / 2, top: rect.y + rect.h / 2 }}
              initial={{ opacity: 0, x: 0, y: 0 }}
              animate={{ opacity: [0, 1, 0], x: Math.cos(a) * 60, y: Math.sin(a) * 40 }}
              transition={{ delay: 1.25, duration: 0.7 }}
            />
          );
        })}

      <motion.p
        className={`fixed whitespace-nowrap rounded-lg bg-slate-950/90 px-3 py-1 text-xs font-semibold shadow-lg ${cfg.captionClass}`}
        style={{ left: rect.x + rect.w / 2, top: rect.y - 32, translateX: '-50%' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ delay: 1.15, duration: 1.1 }}
      >
        {cfg.caption}
      </motion.p>
    </div>
  );
}

interface SeerOrbEffectProps {
  targetUserId: string;
  reduceMotion: boolean;
  onDone: () => void;
}

/** Quả cầu chiêm tinh bay vào thẻ người bị soi (giữ tương thích) */
export function SeerOrbEffect({ targetUserId, reduceMotion, onDone }: SeerOrbEffectProps) {
  return (
    <RoleTargetEffect
      kind="seer"
      targetUserId={targetUserId}
      reduceMotion={reduceMotion}
      onDone={onDone}
    />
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
};

/** Kết quả soi: 👍 đỏ (Sói) / 👎 xanh lá (Dân) bật lên trên thẻ người bị soi */
export function SeerRevealEffect({
  targetUserId,
  targetName,
  verdict,
  reduceMotion,
  onDone,
}: SeerRevealEffectProps) {
  const rect = useCardRect(targetUserId, onDone);

  useEffect(() => {
    if (!rect) return;
    const t = window.setTimeout(onDone, 2800);
    return () => window.clearTimeout(t);
  }, [rect, onDone]);

  if (!rect) return null;
  const style = VERDICT_STYLE[verdict];
  const Icon = verdict === 'wolf' ? ThumbsUp : ThumbsDown;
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
