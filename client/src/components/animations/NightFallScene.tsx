import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { playSound } from '../../utils/sound';

interface NightFallSceneProps {
  dayNumber: number;
  reduceMotion: boolean;
}

// Vị trí sao cố định (tính 1 lần, không random mỗi lần render)
const STARS = Array.from({ length: 40 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return { x: r(1) * 100, y: r(2) * 60, size: 1 + r(3) * 2.5, delay: r(4) * 1.5 };
});

const EYE_CLOSE_DELAY = 1.3; // giây

/** Con cú SVG: mí mắt (màu lông) kéo xuống che mắt để "nhắm mắt" */
function Owl({ reduceMotion }: { reduceMotion: boolean }) {
  const lid = {
    initial: { scaleY: 0 },
    animate: { scaleY: 1 },
    transition: { delay: EYE_CLOSE_DELAY, duration: reduceMotion ? 0 : 0.45, ease: 'easeIn' as const },
    style: { transformBox: 'fill-box' as const, transformOrigin: '50% 0%' },
  };
  return (
    <svg viewBox="0 0 200 220" className="h-48 w-44 drop-shadow-[0_0_30px_rgba(129,140,248,0.35)]">
      {/* cành cây */}
      <path d="M10 200 Q100 185 190 200" stroke="#3f2d20" strokeWidth="10" strokeLinecap="round" fill="none" />
      {/* thân */}
      <ellipse cx="100" cy="125" rx="62" ry="72" fill="#5b4636" />
      <ellipse cx="100" cy="145" rx="40" ry="48" fill="#8b6f56" />
      {/* hoa văn bụng */}
      <path d="M80 135 q5 6 10 0 M100 135 q5 6 10 0 M90 155 q5 6 10 0 M110 155 q5 6 10 0" stroke="#5b4636" strokeWidth="3" fill="none" />
      {/* tai */}
      <path d="M50 70 L45 30 L78 58 Z M150 70 L155 30 L122 58 Z" fill="#5b4636" />
      {/* mặt */}
      <circle cx="74" cy="88" r="28" fill="#d6c2a8" />
      <circle cx="126" cy="88" r="28" fill="#d6c2a8" />
      {/* mắt */}
      <circle cx="74" cy="88" r="18" fill="#fbbf24" />
      <circle cx="126" cy="88" r="18" fill="#fbbf24" />
      <circle cx="74" cy="88" r="8" fill="#111827" />
      <circle cx="126" cy="88" r="8" fill="#111827" />
      {/* mí mắt: hình tròn màu mặt, co giãn theo chiều dọc từ trên xuống */}
      <motion.ellipse cx="74" cy="88" rx="20" ry="20" fill="#b49a7c" {...lid} />
      <motion.ellipse cx="126" cy="88" rx="20" ry="20" fill="#b49a7c" {...lid} />
      {/* đường mi khi đã nhắm */}
      <motion.path
        d="M56 96 Q74 106 92 96 M108 96 Q126 106 144 96"
        stroke="#3f2d20"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: EYE_CLOSE_DELAY + 0.4 }}
      />
      {/* mỏ */}
      <path d="M92 104 L108 104 L100 120 Z" fill="#f59e0b" />
    </svg>
  );
}

export function NightFallScene({ dayNumber, reduceMotion }: NightFallSceneProps) {
  useEffect(() => {
    const t = window.setTimeout(() => playSound('crickets', 0.55), 200);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
      style={{ background: 'radial-gradient(circle at 50% 30%, #1e1b4b 0%, #0b1023 55%, #020308 100%)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
    >
      {STARS.map((s, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-white"
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.size, height: s.size }}
          initial={{ opacity: 0 }}
          animate={{ opacity: reduceMotion ? 0.8 : [0, 1, 0.4, 1] }}
          transition={{ delay: s.delay, duration: 2, repeat: reduceMotion ? 0 : Infinity }}
        />
      ))}

      {/* Trăng */}
      <motion.div
        className="absolute right-[12%] top-[10%] h-24 w-24 rounded-full"
        style={{ background: '#fef3c7', boxShadow: '0 0 60px 10px rgba(254,243,199,0.35), inset -18px -8px 0 0 #fde68a' }}
        initial={{ opacity: 0, y: reduceMotion ? 0 : 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1 }}
      />

      <motion.div
        initial={{ scale: reduceMotion ? 1 : 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.6, ease: 'backOut' }}
      >
        <Owl reduceMotion={reduceMotion} />
      </motion.div>

      {/* Z z z bay lên sau khi cú nhắm mắt */}
      {!reduceMotion &&
        ['z', 'Z', 'z'].map((ch, i) => (
          <motion.span
            key={i}
            className="absolute text-2xl font-bold text-indigo-200"
            style={{ left: `calc(50% + ${60 + i * 18}px)`, top: '38%' }}
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], y: -60 }}
            transition={{ delay: EYE_CLOSE_DELAY + 0.5 + i * 0.3, duration: 1.4 }}
          >
            {ch}
          </motion.span>
        ))}

      <motion.div
        className="mt-6 text-center"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.6 }}
      >
        <p className="text-sm uppercase tracking-[0.4em] text-indigo-300">Đêm {dayNumber}</p>
        <h2 className="mt-2 text-3xl font-bold text-white md:text-4xl">🌙 Trời tối rồi</h2>
        <p className="mt-2 text-slate-300">Cả làng nhắm mắt đi ngủ...</p>
      </motion.div>
    </motion.div>
  );
}
