import { motion } from 'framer-motion';
import { MessagesSquare, Vote } from 'lucide-react';

interface PhaseBannerProps {
  kind: 'speaking' | 'voting';
  durationSec: number;
  reduceMotion: boolean;
}

/** Banner thả xuống từ trên: "Bắt đầu thảo luận" / "Bắt đầu bỏ phiếu" (không chặn thao tác) */
export function PhaseBanner({ kind, durationSec, reduceMotion }: PhaseBannerProps) {
  const isVote = kind === 'voting';
  return (
    <motion.div
      className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4"
      initial={{ opacity: 0, y: reduceMotion ? 0 : -60 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduceMotion ? 0 : -40 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    >
      <div
        className={`flex items-center gap-4 rounded-2xl border px-6 py-4 shadow-2xl backdrop-blur ${
          isVote
            ? 'border-red-400/50 bg-red-950/90 text-red-50'
            : 'border-amber-400/50 bg-amber-950/90 text-amber-50'
        }`}
      >
        <motion.div
          animate={reduceMotion ? undefined : { scale: [1, 1.15, 1] }}
          transition={{ duration: 0.8, repeat: 2 }}
        >
          {isVote ? <Vote className="h-9 w-9" /> : <MessagesSquare className="h-9 w-9" />}
        </motion.div>
        <div>
          <p className="text-xl font-bold">{isVote ? '🗳️ Bắt đầu bỏ phiếu!' : '🗣️ Bắt đầu thảo luận!'}</p>
          <p className="text-sm opacity-80">
            {isVote ? 'Chọn người bạn nghi ngờ nhất' : 'Bàn bạc tìm ra Ma Sói'} · {durationSec} giây
          </p>
        </div>
      </div>
    </motion.div>
  );
}
