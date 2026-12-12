import { motion } from 'framer-motion';
import { Skull } from 'lucide-react';
import type { DeathCause } from '@shared/index';

interface DeathSceneProps {
  cause: DeathCause;
  dayNumber: number;
  reduceMotion: boolean;
  onClose: () => void;
}

const CAUSE_TEXT: Record<DeathCause, string> = {
  wolf_bite: 'Bạn đã bị Ma Sói cắn chết',
  lone_wolf: 'Bạn đã bị Sói Cô Độc cắn chết',
  witch_poison: 'Phù Thủy đã đầu độc bạn',
  hunter_shot: 'Bạn trúng phát súng cuối cùng của Thợ Săn',
  gunner_shot: 'Bạn đã bị Xạ Thủ bắn hạ',
  lynch: 'Dân làng đã bỏ phiếu treo cổ bạn',
  lover_suicide: 'Bạn đã tự vẫn theo người yêu',
  jailer_execute: 'Bạn đã bị Quản Ngục xử tử',
  priest_water: 'Bạn đã gục ngã bởi Nước Thánh',
  solo_kill: 'Bạn đã bị kẻ sát nhân giết chết',
  trap_kill: 'Bạn đã sập bẫy',
  revenge_link: 'Bạn bị kéo chết theo lời thề báo thù',
  delayed_effect: 'Lời nguyền đã cướp đi mạng sống của bạn',
};

/* ------------------------------------------------------------------ */
/* Bị treo cổ: giàn hành hình, thân người rơi xuống rồi đung đưa      */
/* ------------------------------------------------------------------ */
function LynchArt({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <svg viewBox="0 0 400 400" className="h-[min(60vh,420px)] w-auto">
      {/* trăng máu */}
      <circle cx="320" cy="70" r="36" fill="#b91c1c" opacity="0.8" />
      {/* giàn gỗ */}
      <g fill="#2b1d14" stroke="#120b07" strokeWidth="3">
        <rect x="40" y="330" width="320" height="22" />
        <rect x="90" y="60" width="18" height="272" />
        <rect x="90" y="56" width="190" height="16" />
        <path d="M108 120 L160 72 L172 72 L108 132 Z" />
        <rect x="70" y="352" width="14" height="40" />
        <rect x="316" y="352" width="14" height="40" />
      </g>
      {/* dây + người (đung đưa quanh điểm buộc dây trên xà) */}
      <motion.g
        style={{ transformOrigin: '262px 72px' }}
        initial={{ y: reduceMotion ? 0 : -70 }}
        animate={
          reduceMotion
            ? { y: 0 }
            : { y: [-70, 8, 0], rotate: [0, 0, 5, -4, 3, -2, 0] }
        }
        transition={{ duration: 3.2, times: [0, 0.18, 0.3], ease: 'easeOut' }}
      >
        <line x1="262" y1="72" x2="262" y2="150" stroke="#a8865a" strokeWidth="5" />
        <ellipse cx="262" cy="158" rx="12" ry="9" fill="none" stroke="#a8865a" strokeWidth="5" />
        <g fill="#0b0f1a" stroke="#0b0f1a" strokeLinecap="round">
          <circle cx="262" cy="178" r="18" />
          <path d="M262 196 L262 262" strokeWidth="16" />
          <path d="M262 206 L246 248 M262 206 L278 248" strokeWidth="8" />
          <path d="M262 260 L252 310 M262 260 L272 310" strokeWidth="9" />
        </g>
      </motion.g>
      {/* đám đông cầm đuốc */}
      {[30, 80, 130, 180, 230, 280, 330, 375].map((x, i) => (
        <g key={x}>
          <circle cx={x} cy={372 - (i % 2) * 6} r="14" fill="#05060a" />
          <rect x={x - 18} y={382 - (i % 2) * 6} width="36" height="30" rx="12" fill="#05060a" />
          {i % 3 === 0 && (
            <>
              <line x1={x + 16} y1={385} x2={x + 22} y2={335} stroke="#3f2d20" strokeWidth="4" />
              <motion.path
                d={`M${x + 22} 335 q-9 -14 0 -28 q9 14 0 28 z`}
                fill="#f59e0b"
                animate={reduceMotion ? undefined : { scaleY: [1, 1.25, 0.9, 1.15, 1] }}
                style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
                transition={{ duration: 0.8, repeat: Infinity }}
              />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Bị Sói cắn: đầu sói hiện ra, 3 vết cào rạch ngang + máu chảy        */
/* ------------------------------------------------------------------ */
const CLAWS = [
  'M70 60 Q190 170 300 330',
  'M120 40 Q240 160 340 300',
  'M170 25 Q280 140 370 260',
];
const DRIPS = [
  { x: 120, y: 120 },
  { x: 210, y: 200 },
  { x: 175, y: 105 },
  { x: 265, y: 190 },
  { x: 230, y: 95 },
  { x: 320, y: 180 },
];

function WolfArt({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <svg viewBox="0 0 400 400" className="h-[min(60vh,420px)] w-auto">
      {/* đầu sói */}
      <motion.g
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, ease: 'backOut' }}
        style={{ transformOrigin: '200px 200px' }}
      >
        <path
          d="M80 80 L140 156 L260 156 L320 80 L316 220 L260 300 L200 350 L140 300 L84 220 Z"
          fill="#111827"
          stroke="#7f1d1d"
          strokeWidth="6"
        />
        <path d="M150 210 L182 226 L150 232 Z M250 210 L218 226 L250 232 Z" fill="#ef4444" />
        <motion.path
          d="M150 210 L182 226 L150 232 Z M250 210 L218 226 L250 232 Z"
          fill="#fca5a5"
          animate={reduceMotion ? undefined : { opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        <path d="M176 300 L200 318 L224 300" stroke="#e5e7eb" strokeWidth="6" fill="none" />
      </motion.g>
      {/* vết cào */}
      {CLAWS.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          stroke="#dc2626"
          strokeWidth="16"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 1 + i * 0.12, duration: reduceMotion ? 0 : 0.25, ease: 'easeIn' }}
        />
      ))}
      {/* máu chảy */}
      {DRIPS.map((d, i) => (
        <motion.rect
          key={i}
          x={d.x - 5}
          y={d.y}
          width="10"
          rx="5"
          fill="#991b1b"
          initial={{ height: 0 }}
          animate={{ height: reduceMotion ? 40 : [0, 30 + (i % 3) * 25] }}
          transition={{ delay: 1.6 + i * 0.15, duration: 1.4, ease: 'easeIn' }}
        />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Bị Phù Thủy đầu độc: mũ phù thủy + bình độc nghiêng, giọt xanh rơi  */
/* ------------------------------------------------------------------ */
function PoisonArt({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <svg viewBox="0 0 400 400" className="h-[min(60vh,420px)] w-auto">
      {/* Phù thủy: mũ nhọn + đôi mắt phát sáng dưới vành mũ */}
      <motion.g initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8 }}>
        <path d="M40 150 L95 20 Q110 10 112 40 L140 150 Z" fill="#1e1b4b" stroke="#a855f7" strokeWidth="4" />
        <ellipse cx="92" cy="152" rx="80" ry="16" fill="#1e1b4b" stroke="#a855f7" strokeWidth="4" />
        <rect x="64" y="130" width="58" height="12" fill="#a855f7" />
        <path d="M62 176 Q92 230 122 176 Z" fill="#0b0f1a" />
        <motion.circle cx="80" cy="186" r="5" fill="#a3e635" animate={reduceMotion ? undefined : { opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
        <motion.circle cx="104" cy="186" r="5" fill="#a3e635" animate={reduceMotion ? undefined : { opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
      </motion.g>
      {/* bình độc nghiêng rót */}
      <motion.g
        style={{ transformOrigin: '250px 230px' }}
        initial={{ rotate: 0, y: 40, opacity: 0 }}
        animate={{ rotate: reduceMotion ? -50 : [0, 0, -55], y: 0, opacity: 1 }}
        transition={{ duration: 1.8, times: [0, 0.4, 1] }}
      >
        <path
          d="M236 120 L264 120 L264 160 Q310 180 310 235 Q310 300 250 300 Q190 300 190 235 Q190 180 236 160 Z"
          fill="#14532d"
          stroke="#bbf7d0"
          strokeWidth="5"
        />
        <path d="M196 240 Q250 220 304 240 Q304 296 250 296 Q196 296 196 240 Z" fill="#22c55e" />
        <rect x="230" y="104" width="40" height="18" rx="4" fill="#7c2d12" />
        {/* đầu lâu trên nhãn */}
        <circle cx="250" cy="248" r="16" fill="#f8fafc" />
        <circle cx="244" cy="246" r="4" fill="#14532d" />
        <circle cx="256" cy="246" r="4" fill="#14532d" />
        <rect x="245" y="258" width="10" height="8" fill="#f8fafc" />
      </motion.g>
      {/* giọt độc rơi */}
      {!reduceMotion &&
        [0, 1, 2, 3, 4].map((i) => (
          <motion.circle
            key={i}
            cx={190 - i * 4}
            cy={150}
            r="8"
            fill="#4ade80"
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 1, 0], y: [0, 60, 160, 210] }}
            transition={{ delay: 1.9 + i * 0.25, duration: 1, ease: 'easeIn' }}
          />
        ))}
      {/* vũng độc sủi bọt */}
      <motion.ellipse
        cx="180"
        cy="370"
        rx="120"
        ry="16"
        fill="#16a34a"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 0.9 }}
        transition={{ delay: 2.3, duration: 1 }}
        style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Bị bắn: nhìn qua ống ngắm của Thợ Săn, tâm ngắm dò rồi khoá vào bạn */
/* ------------------------------------------------------------------ */
function ScopeArt({ reduceMotion, shooter }: { reduceMotion: boolean; shooter: string }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 400 400" className="h-[min(60vh,420px)] w-auto">
        <defs>
          <clipPath id="scope-clip">
            <circle cx="200" cy="200" r="170" />
          </clipPath>
        </defs>
        <circle cx="200" cy="200" r="176" fill="#020308" />
        <g clipPath="url(#scope-clip)">
          <rect width="400" height="400" fill="#1f2a1c" />
          {/* cây rừng */}
          {[20, 70, 300, 350].map((x) => (
            <path key={x} d={`M${x} 400 L${x + 30} 120 L${x + 60} 400 Z`} fill="#0f1a0d" />
          ))}
          {/* bạn — bóng người ở giữa */}
          <g fill="#0b0f1a">
            <circle cx="200" cy="200" r="24" />
            <rect x="172" y="228" width="56" height="100" rx="22" />
          </g>
          <text x="200" y="300" textAnchor="middle" fill="#fca5a5" fontSize="20" fontWeight="bold">
            BẠN
          </text>
          {/* tâm ngắm dò tìm rồi khoá */}
          <motion.g
            initial={{ x: -110, y: 70 }}
            animate={reduceMotion ? { x: 0, y: 0 } : { x: [-110, 80, -40, 20, 0], y: [70, -60, 40, -10, 0] }}
            transition={{ duration: 2.2, ease: 'easeInOut' }}
          >
            <circle cx="200" cy="200" r="46" fill="none" stroke="#ef4444" strokeWidth="3" />
            <path d="M200 120 L200 175 M200 225 L200 280 M120 200 L175 200 M225 200 L280 200" stroke="#ef4444" strokeWidth="3" />
            <circle cx="200" cy="200" r="3" fill="#ef4444" />
          </motion.g>
        </g>
        <circle cx="200" cy="200" r="170" fill="none" stroke="#000" strokeWidth="14" />
      </svg>
      {/* chớp sáng khi nổ súng */}
      <motion.div
        className="pointer-events-none fixed inset-0 bg-white"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0] }}
        transition={{ delay: 2.2, duration: 0.5, times: [0, 0.1, 1], ease: 'easeOut' }}
      />
      {/* Thợ Săn hiện ra ở góc */}
      <motion.div
        className="absolute -bottom-2 -right-6 flex items-center gap-2 rounded-xl bg-black/70 px-3 py-2 text-sm text-amber-200"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.4 }}
      >
        <svg viewBox="0 0 60 40" className="h-8 w-12">
          <path d="M8 14 L30 4 L52 14 Z" fill="#78350f" />
          <rect x="4" y="13" width="52" height="5" rx="2" fill="#78350f" />
          <circle cx="30" cy="26" r="9" fill="#d6c2a8" />
          <path d="M0 34 L60 30" stroke="#a8a29e" strokeWidth="4" />
        </svg>
        {shooter} đang ngắm bạn...
      </motion.div>
    </div>
  );
}

function variantOf(cause: DeathCause): 'lynch' | 'wolf' | 'poison' | 'scope' | 'generic' {
  if (cause === 'lynch') return 'lynch';
  if (cause === 'wolf_bite' || cause === 'lone_wolf') return 'wolf';
  if (cause === 'witch_poison') return 'poison';
  if (cause === 'hunter_shot' || cause === 'gunner_shot') return 'scope';
  return 'generic';
}

const BACKGROUND: Record<ReturnType<typeof variantOf>, string> = {
  lynch: 'radial-gradient(circle at 70% 20%, #450a0a 0%, #1c0a05 50%, #05060a 100%)',
  wolf: 'radial-gradient(circle at 50% 45%, #3f0d0d 0%, #0a0303 70%)',
  poison: 'radial-gradient(circle at 55% 55%, #14532d 0%, #1e1b4b 60%, #05060a 100%)',
  scope: '#020308',
  generic: 'radial-gradient(circle at 50% 40%, #1f2937 0%, #05060a 75%)',
};

/** Hiệu ứng cái chết — CHỈ hiện trên máy người vừa chết */
export function DeathScene({ cause, dayNumber, reduceMotion, onClose }: DeathSceneProps) {
  const variant = variantOf(cause);
  const textDelay = variant === 'scope' ? 2.6 : variant === 'generic' ? 0.4 : 1.6;

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden px-4"
      style={{ background: BACKGROUND[variant] }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      {/* viền đỏ nhói như tim đập */}
      {variant !== 'scope' && (
        <motion.div
          className="pointer-events-none absolute inset-0"
          style={{ boxShadow: 'inset 0 0 160px 40px rgba(185,28,28,0.55)' }}
          animate={reduceMotion ? undefined : { opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.1, repeat: Infinity }}
        />
      )}
      {variant === 'poison' && !reduceMotion && (
        <motion.div
          className="pointer-events-none absolute inset-0 bg-lime-400"
          animate={{ opacity: [0, 0.18, 0.06, 0.2] }}
          transition={{ delay: 2, duration: 2.5 }}
        />
      )}

      {variant === 'lynch' && <LynchArt reduceMotion={reduceMotion} />}
      {variant === 'wolf' && <WolfArt reduceMotion={reduceMotion} />}
      {variant === 'poison' && <PoisonArt reduceMotion={reduceMotion} />}
      {variant === 'scope' && (
        <ScopeArt reduceMotion={reduceMotion} shooter={cause === 'gunner_shot' ? 'Xạ Thủ' : 'Thợ Săn'} />
      )}
      {variant === 'generic' && <Skull className="h-40 w-40 text-slate-300" />}

      <motion.div
        className="relative mt-6 text-center"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduceMotion ? 0 : textDelay, duration: 0.6 }}
      >
        <p className="text-xs uppercase tracking-[0.4em] text-red-300/80">
          💀 Bạn đã chết · Ngày {dayNumber}
        </p>
        <h2 className="mt-2 text-2xl font-bold text-white md:text-3xl">{CAUSE_TEXT[cause]}</h2>
        <p className="mt-2 text-sm text-slate-400">
          Chỉ mình bạn thấy được điều này. Bạn vẫn có thể theo dõi ván và chat ở kênh Người Chết.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 rounded-xl border border-white/20 bg-white/10 px-6 py-2 text-sm font-semibold text-white hover:bg-white/20"
        >
          Đóng
        </button>
      </motion.div>
    </motion.div>
  );
}
