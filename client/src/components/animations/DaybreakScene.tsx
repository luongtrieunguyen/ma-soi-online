import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Skull } from 'lucide-react';
import { PHASE_ANIMATION_MS, ROLE_MAP, type SanitizedRoomState } from '@shared/index';
import { playSound } from '../../utils/sound';

interface DaybreakSceneProps {
  roomState: SanitizedRoomState;
  reduceMotion: boolean;
}

const SUNRISE_MS = 3000; // sau khoảng này chuyển sang thông báo người chết

function Sun({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <svg viewBox="0 0 200 200" className="h-44 w-44">
      <motion.g
        style={{ transformOrigin: '100px 100px' }}
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d="M100 4 L108 30 L92 30 Z"
            fill="#fbbf24"
            transform={`rotate(${i * 30} 100 100)`}
          />
        ))}
      </motion.g>
      <circle cx="100" cy="100" r="56" fill="#fde047" />
      <circle cx="100" cy="100" r="46" fill="#facc15" />
    </svg>
  );
}

export function DaybreakScene({ roomState, reduceMotion }: DaybreakSceneProps) {
  const [stage, setStage] = useState<'sunrise' | 'deaths'>('sunrise');

  useEffect(() => {
    const sound = window.setTimeout(() => playSound('rooster', 0.7), 350);
    const next = window.setTimeout(() => setStage('deaths'), SUNRISE_MS);
    return () => {
      window.clearTimeout(sound);
      window.clearTimeout(next);
    };
  }, []);

  const dead = (roomState.recentDeathUserIds ?? [])
    .map((id) => roomState.players.find((p) => p.userId === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const deathListSec = Math.round((PHASE_ANIMATION_MS.morningReveal - SUNRISE_MS) / 1000);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      {/* Nền sáng dần: lớp tối mờ đi để lộ lớp bình minh bên dưới */}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to top, #fde68a 0%, #fdba74 35%, #7dd3fc 100%)' }}
      />
      <motion.div
        className="absolute inset-0 bg-[#0b1023]"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0.2 : 1.8, ease: 'easeOut' }}
      />

      <AnimatePresence mode="wait">
        {stage === 'sunrise' ? (
          <motion.div
            key="sunrise"
            className="relative flex flex-col items-center"
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4 }}
          >
            <motion.div
              initial={{ y: reduceMotion ? 0 : 220, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: reduceMotion ? 0.2 : 1.6, ease: 'easeOut' }}
            >
              <Sun reduceMotion={reduceMotion} />
            </motion.div>
            <motion.div
              className="mt-4 text-center"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9, duration: 0.5 }}
            >
              <p className="text-sm uppercase tracking-[0.4em] text-amber-900/70">Ngày {roomState.dayNumber}</p>
              <h2 className="mt-2 text-4xl font-bold text-amber-950">☀️ Trời sáng rồi!</h2>
              <p className="mt-2 text-amber-900">🐓 Ò ó o... Cả làng thức dậy</p>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="deaths"
            className="relative w-full max-w-lg px-4"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
          >
            <div className="rounded-2xl border border-white/20 bg-slate-950/85 p-6 text-center text-slate-100 shadow-2xl backdrop-blur">
              {dead.length === 0 ? (
                <>
                  <p className="text-4xl">🕊️</p>
                  <h3 className="mt-2 text-xl font-bold text-emerald-300">Một đêm bình yên</h3>
                  <p className="mt-1 text-sm text-slate-300">Không ai thiệt mạng đêm qua.</p>
                </>
              ) : (
                <>
                  <h3 className="text-xl font-bold text-red-400">Đêm qua, làng đã mất {dead.length} người</h3>
                  <ul className="mt-4 space-y-2">
                    {dead.map((p, i) => (
                      <motion.li
                        key={p.userId}
                        className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-left"
                        initial={{ opacity: 0, x: reduceMotion ? 0 : -24 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.25 + i * 0.35 }}
                      >
                        <Skull className="h-6 w-6 shrink-0 text-red-400" />
                        <div>
                          <p className="font-semibold">
                            #{p.seatNumber} {p.displayName}
                          </p>
                          {p.revealedRoleId && (
                            <p className="text-xs text-slate-400">
                              {ROLE_MAP[p.revealedRoleId]?.name ?? p.revealedRoleId}
                            </p>
                          )}
                        </div>
                      </motion.li>
                    ))}
                  </ul>
                </>
              )}
              <motion.p
                className="mt-5 text-xs text-slate-400"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1 }}
              >
                Thời gian thảo luận sẽ bắt đầu sau ~{deathListSec} giây...
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
