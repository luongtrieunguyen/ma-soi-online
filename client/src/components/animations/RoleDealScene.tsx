import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Eye, Shield } from 'lucide-react';
import { ROLE_MAP, type SanitizedRoomState } from '@shared/index';
import { RoleAvatar } from '../roles/RoleAvatar';
import { getFactionMeta } from '../../utils/roleHelpers';

interface RoleDealSceneProps {
  roomState: SanitizedRoomState;
  reduceMotion: boolean;
  onClose: () => void;
}

const DEAL_MS = 2400; // thời gian bay bài trước khi lật lá của mình

/** Mặt sau lá bài (dùng chung cho bài đang bay và bài chờ lật) */
function CardBack({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-full w-full rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-indigo-950 via-slate-900 to-red-950 shadow-xl ${className}`}
    >
      <div className="m-2 flex h-[calc(100%-1rem)] items-center justify-center rounded-xl border border-amber-200/30">
        <span className="text-3xl">🐺</span>
      </div>
    </div>
  );
}

export function RoleDealScene({ roomState, reduceMotion, onClose }: RoleDealSceneProps) {
  const [stage, setStage] = useState<'dealing' | 'reveal'>(reduceMotion ? 'reveal' : 'dealing');
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    if (stage !== 'dealing') return;
    const t = window.setTimeout(() => setStage('reveal'), DEAL_MS);
    return () => window.clearTimeout(t);
  }, [stage]);

  const seatCount = Math.min(
    12,
    roomState.players.filter((p) => !p.isSpectatorModerator && !p.isSpectator).length,
  );
  const role = roomState.myRoleId ? ROLE_MAP[roomState.myRoleId] : undefined;
  const faction = role ? getFactionMeta(role.factionGroup) : undefined;
  const accent = faction?.accentColor ?? '#818cf8';
  const wolfMates = roomState.players.filter((p) => p.isWolfTeammate).map((p) => p.displayName);
  const lover = roomState.players.find((p) => p.isLoverPartner)?.displayName;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950/90 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      {stage === 'dealing' && (
        <>
          <motion.p
            className="absolute bottom-[8%] z-10 rounded-full bg-slate-950/70 px-4 py-1.5 text-lg font-semibold tracking-wide text-amber-200"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            🎴 Quản trò đang chia bài...
          </motion.p>
          {/* Chồng bài ở giữa */}
          <div className="absolute h-36 w-24">
            <CardBack />
          </div>
          {/* Các lá bài bay ra vị trí của từng người chơi (xếp quanh hình elip) */}
          {Array.from({ length: seatCount }, (_, i) => {
            const angle = (i / seatCount) * Math.PI * 2 - Math.PI / 2;
            const x = `${Math.cos(angle) * 38}vw`;
            const y = `${Math.sin(angle) * 28}vh`;
            return (
              <motion.div
                key={i}
                className="absolute h-36 w-24"
                initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                animate={{ x, y, rotate: (angle * 180) / Math.PI + 90, opacity: [1, 1, 0.85] }}
                transition={{ delay: 0.2 + i * 0.12, duration: 0.55, ease: 'easeOut' }}
              >
                <CardBack />
              </motion.div>
            );
          })}
        </>
      )}

      {stage === 'reveal' && (
        <div className="flex w-full max-w-3xl flex-col items-center gap-6 px-4 md:flex-row md:items-center md:justify-center">
          {/* Lá bài lật */}
          <div className="h-80 w-56 shrink-0" style={{ perspective: 1200 }}>
            <motion.div
              className="relative h-full w-full"
              style={{ transformStyle: 'preserve-3d' }}
              initial={{ rotateY: 0, scale: 0.7 }}
              animate={{ rotateY: 180, scale: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.9, delay: reduceMotion ? 0 : 0.2, ease: 'easeInOut' }}
            >
              <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
                <CardBack />
              </div>
              <div
                className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl border-2 bg-slate-900 shadow-2xl"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                  borderColor: accent,
                  boxShadow: `0 0 40px -6px ${accent}`,
                }}
              >
                <div className="relative flex-1">
                  {role ? (
                    <RoleAvatar roleId={role.id} size="fill" />
                  ) : roomState.myIsModerator ? (
                    <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-amber-950/60 via-slate-900 to-slate-950 text-amber-300">
                      <Shield className="h-20 w-20" />
                    </div>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-purple-950/60 via-slate-900 to-slate-950 text-purple-300">
                      <Eye className="h-20 w-20" />
                    </div>
                  )}
                </div>
                <div className="px-3 py-2 text-center" style={{ background: `${accent}26` }}>
                  <p className="text-lg font-bold text-white">
                    {role?.name ?? (roomState.myIsModerator ? 'Quản Trò' : 'Khán Giả')}
                  </p>
                  {faction ? (
                    <p className="text-xs text-slate-300">{faction.title}</p>
                  ) : (
                    <p className="text-xs text-slate-300">
                      {roomState.myIsModerator ? 'Điều phối ván đấu' : 'Theo dõi trận đấu'}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Tóm tắt chức năng */}
          <motion.div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/90 p-5 text-slate-100 shadow-xl"
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduceMotion ? 0 : 1.1, duration: 0.5 }}
          >
            {role ? (
              <>
                <p className="text-xs uppercase tracking-widest text-slate-400">Vai trò của bạn</p>
                <h2 className="mt-1 text-2xl font-bold" style={{ color: accent }}>
                  {role.name}
                  {role.englishName && (
                    <span className="ml-2 text-sm font-normal text-slate-400">({role.englishName})</span>
                  )}
                </h2>
                <p className="mt-3 text-sm leading-relaxed">{role.shortDesc}</p>

                {wolfMates.length > 0 && (
                  <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    🐺 Đồng đội Sói: <b>{wolfMates.join(', ')}</b>
                  </p>
                )}
                {lover && (
                  <p className="mt-3 rounded-lg bg-pink-500/10 px-3 py-2 text-sm text-pink-300">
                    💞 Người yêu của bạn: <b>{lover}</b>
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setShowDetail((v) => !v)}
                  className="mt-4 flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  <ChevronDown className={`h-4 w-4 transition ${showDetail ? 'rotate-180' : ''}`} />
                  {showDetail ? 'Ẩn chi tiết' : 'Xem chi tiết luật chơi'}
                </button>
                {showDetail && (
                  <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {role.detailedDesc}
                  </p>
                )}
              </>
            ) : roomState.myIsModerator ? (
              <>
                <p className="text-xs uppercase tracking-widest text-amber-400">Vai trò của bạn</p>
                <h2 className="mt-1 text-2xl font-bold text-amber-300">Quản Trò</h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">
                  Bạn đang điều phối và quan sát toàn bộ diễn biến ván đấu. Chúc trận đấu thật kịch tính!
                </p>
              </>
            ) : (
              <>
                <p className="text-xs uppercase tracking-widest text-purple-400">Vai trò của bạn</p>
                <h2 className="mt-1 text-2xl font-bold text-purple-300">Khán Giả</h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">
                  Bạn đang theo dõi ván đấu với vai trò Khán Giả. Bạn có thể xem Chat Chung và trò chuyện cùng mọi người ở kênh Người Chết.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-xl py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
              style={{ background: accent }}
            >
              Đã hiểu
            </button>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
