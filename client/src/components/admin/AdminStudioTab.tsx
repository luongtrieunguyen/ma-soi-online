import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Eye,
  FlaskConical,
  Moon,
  Play,
  Skull,
  Sparkles,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import {
  PHASE_ANIMATION_MS,
  ROLE_CATALOG,
  createDefaultRoomSettings,
  type DeathCause,
  type RoomSettings,
  type SanitizedRoomState,
  type SeerVerdict,
} from '@shared/index';
import { playSound } from '../../utils/sound';
import { DaybreakScene } from '../animations/DaybreakScene';
import { DeathScene } from '../animations/DeathScene';
import { NightFallScene } from '../animations/NightFallScene';
import { PhaseBanner } from '../animations/PhaseBanner';
import { RoleDealScene } from '../animations/RoleDealScene';
import {
  RoleTargetEffect,
  SeerRevealEffect,
  type RoleActionEffectKind,
} from '../animations/RoleActionEffects';
import { SoundToggle } from '../animations/SoundToggle';
import { RoleDeckConfigurator } from '../roles/RoleDeckConfigurator';

interface AdminStudioTabProps {
  adminUsername: string;
  onCreateSandboxRoom: (settings: RoomSettings) => void;
  creating: boolean;
  error: string | null;
}

type PreviewScene =
  | { kind: 'deal'; roleId: string }
  | { kind: 'night'; dayNumber: number }
  | { kind: 'morning'; deadCount: number }
  | { kind: 'death'; cause: DeathCause; dayNumber: number }
  | { kind: 'roleEffect'; effectKind: RoleActionEffectKind; targetUserId: string }
  | { kind: 'seerReveal'; targetUserId: string; verdict: SeerVerdict }
  | { kind: 'banner'; bannerKind: 'speaking' | 'voting' }
  | null;

const DEATH_CAUSE_OPTIONS: Array<{ value: DeathCause; label: string }> = [
  { value: 'wolf_bite', label: 'Ma Sói cắn (wolf_bite)' },
  { value: 'lone_wolf', label: 'Sói Cô Độc cắn (lone_wolf)' },
  { value: 'lynch', label: 'Treo cổ (lynch)' },
  { value: 'witch_poison', label: 'Phù Thủy đầu độc (witch_poison)' },
  { value: 'hunter_shot', label: 'Thợ Săn bắn (hunter_shot)' },
  { value: 'gunner_shot', label: 'Xạ Thủ bắn (gunner_shot)' },
  { value: 'lover_suicide', label: 'Cặp đôi tự vẫn (lover_suicide)' },
  { value: 'jailer_execute', label: 'Quản Ngục xử tử (jailer_execute)' },
  { value: 'priest_water', label: 'Nước Thánh (priest_water)' },
  { value: 'solo_kill', label: 'Sát thủ Solo (solo_kill)' },
  { value: 'trap_kill', label: 'Bẫy Thú (trap_kill)' },
  { value: 'revenge_link', label: 'Báo thù (revenge_link)' },
  { value: 'delayed_effect', label: 'Hiệu ứng trễ / Tin tặc (delayed_effect)' },
];

export function AdminStudioTab({
  adminUsername,
  onCreateSandboxRoom,
  creating,
  error,
}: AdminStudioTabProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [subTab, setSubTab] = useState<'effects' | 'sandbox'>('effects');

  // Effect test controls
  const [selectedRoleId, setSelectedRoleId] = useState('seer');
  const [selectedDeathCause, setSelectedDeathCause] = useState<DeathCause>('wolf_bite');
  const [selectedSeerVerdict, setSelectedSeerVerdict] = useState<SeerVerdict>('wolf');
  const [nightDay, setNightDay] = useState(1);
  const [morningDeadCount, setMorningDeadCount] = useState(1);
  const [activeScene, setActiveScene] = useState<PreviewScene>(null);

  // Sandbox room config
  const [sandboxSettings, setSandboxSettings] = useState<RoomSettings>(() => ({
    ...createDefaultRoomSettings(),
    roomName: `Sandbox (${adminUsername})`,
    hostMode: 'MANUAL_MODERATOR',
  }));

  const totalSelectedRoles = useMemo(
    () =>
      Object.values(sandboxSettings.roleCounts).reduce(
        (sum, count) => sum + (count > 0 ? count : 0),
        0,
      ),
    [sandboxSettings.roleCounts],
  );
  const isCountMatched = totalSelectedRoles === sandboxSettings.maxPlayers;

  // Auto-close timed scenes matching PhaseTransitionOverlay
  useEffect(() => {
    if (!activeScene) return;
    let ms: number | null = null;
    if (activeScene.kind === 'night') ms = PHASE_ANIMATION_MS.nightIntro - 500;
    else if (activeScene.kind === 'morning') ms = PHASE_ANIMATION_MS.morningReveal - 500;
    else if (activeScene.kind === 'banner') ms = PHASE_ANIMATION_MS.dayAnnounce - 300;
    if (ms === null) return;

    const timer = window.setTimeout(() => setActiveScene(null), ms);
    return () => window.clearTimeout(timer);
  }, [activeScene]);

  const mockRoomState: SanitizedRoomState = useMemo(() => {
    const dummyPlayers = Array.from({ length: 8 }, (_, idx) => ({
      userId: `preview_${idx + 1}`,
      displayName: `Người chơi ${idx + 1}`,
      avatarKey: `avatar-${(idx % 8) + 1}`,
      seatNumber: idx + 1,
      isHost: idx === 0,
      isSpectatorModerator: false,
      isAlive: idx >= (activeScene?.kind === 'morning' ? activeScene.deadCount : 0),
      isConnected: true,
      isMicOn: false,
      micEndsAt: null,
      voteCount: 0,
      votedForUserId: null,
    }));

    const deadIds =
      activeScene?.kind === 'morning'
        ? dummyPlayers.slice(0, activeScene.deadCount).map((p) => p.userId)
        : [];

    return {
      roomId: 'PREVIEW',
      settings: sandboxSettings,
      phase: 'ROLE_REVEAL',
      dayNumber: nightDay,
      phaseEndsAt: null,
      isWaitingManualAdvance: true,
      players: dummyPlayers,
      myUserId: 'preview_1',
      myRoleId: selectedRoleId,
      myFaction: 'VILLAGER',
      myIsAlive: true,
      myIsModerator: false,
      nightPrompt: null,
      dayPrompt: null,
      skipSpeakingAgreedUserIds: [],
      skipSpeakingRequiredCount: 8,
      privateNotices: [],
      seerHistory: [],
      systemAnnouncements: [],
      recentDeathUserIds: deadIds,
      allowedChatChannels: ['public'],
    };
  }, [activeScene, nightDay, sandboxSettings, selectedRoleId]);

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-950/20 px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-amber-200">
            <FlaskConical className="h-5 w-5 text-amber-400" />
            <span>Admin Studio ({adminUsername})</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-300">
            Khu vực dành riêng cho Admin để test từng hiệu ứng animation/âm thanh hoặc mở Phòng Ảo điều khiển NPC.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('effects')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === 'effects'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Test Hiệu Ứng & Âm Thanh</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sandbox')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === 'sandbox'
                ? 'bg-indigo-500 text-white'
                : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Play className="h-4 w-4" />
            <span>Tạo Phòng Ảo (NPC Engine)</span>
          </button>
        </div>
      </div>

      {subTab === 'effects' ? (
        <div className="grid gap-5 md:grid-cols-2">
          {/* Card 1: Phát bài & Pha ngày/đêm */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-5">
            <h3 className="text-sm font-bold text-white">1. Hiệu ứng Lật Bài & Ngày / Đêm</h3>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
              <label className="block text-xs font-medium text-slate-300">
                Chọn vai trò test hiệu ứng phát/lật bài
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white outline-none"
                >
                  {ROLE_CATALOG.filter((r) => !r.isRandomSlot).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.id})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setActiveScene({ kind: 'deal', roleId: selectedRoleId })}
                  className="rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  Phát bài
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
                <label className="block text-xs text-slate-300">Đêm số</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={nightDay}
                  onChange={(e) => setNightDay(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => setActiveScene({ kind: 'night', dayNumber: nightDay })}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span>Cảnh Trời Tối</span>
                </button>
              </div>

              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
                <label className="block text-xs text-slate-300">Số người chết đêm qua</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={morningDeadCount}
                  onChange={(e) =>
                    setMorningDeadCount(Math.min(4, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => setActiveScene({ kind: 'morning', deadCount: morningDeadCount })}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>Cảnh Bình Minh</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveScene({ kind: 'banner', bannerKind: 'speaking' })}
                className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Banner Thảo luận
              </button>
              <button
                type="button"
                onClick={() => setActiveScene({ kind: 'banner', bannerKind: 'voting' })}
                className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                Banner Bỏ phiếu
              </button>
            </div>
          </div>

          {/* Card 2: Cảnh chết, Tiên Tri & Âm thanh */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-5">
            <h3 className="text-sm font-bold text-white">2. Hiệu ứng Chết, Tiên Tri & Âm Thanh</h3>

            <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
              <label className="block text-xs font-medium text-slate-300">
                Chọn nguyên nhân cái chết (`DeathCause`)
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedDeathCause}
                  onChange={(e) => setSelectedDeathCause(e.target.value as DeathCause)}
                  className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white outline-none"
                >
                  {DEATH_CAUSE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'death',
                      cause: selectedDeathCause,
                      dayNumber: nightDay,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <Skull className="h-3.5 w-3.5" />
                  <span>Xem cảnh chết</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Test Tiên Tri soi (bay quả cầu tới thẻ mẫu)
                </span>
                <select
                  value={selectedSeerVerdict}
                  onChange={(e) => setSelectedSeerVerdict(e.target.value as SeerVerdict)}
                  className="rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1 text-xs text-white"
                >
                  <option value="wolf">Phe Ma Sói (wolf)</option>
                  <option value="villager">Phe Dân Làng (villager)</option>
                  <option value="solo">Phe Solo (solo)</option>
                </select>
              </div>

              <div
                data-player-card="preview_seer_target"
                className="flex items-center justify-between rounded-xl border border-indigo-400/35 bg-slate-900 px-4 py-3 text-xs"
              >
                <span className="font-bold text-white">Mục tiêu mẫu #1</span>
                <span className="text-slate-400">Thẻ nhận hiệu ứng Tiên Tri</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'seer',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Cầu Pha Lê (Tiên Tri)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'hunter',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <span>🎯 Tâm ngắm (Thợ Săn)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'witch_heal',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <span>🧪 Bình Cứu Dương (Phù Thủy)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'witch_poison',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <span>☠️ Bình Độc Lá (Phù Thủy)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'bodyguard',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
                >
                  <span>🛡️ Khiên (Bảo Vệ)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'roleEffect',
                      effectKind: 'werewolf',
                      targetUserId: 'preview_seer_target',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  <span>🐺 Vết cào (Ma Sói)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveScene({
                      kind: 'seerReveal',
                      targetUserId: 'preview_seer_target',
                      verdict: selectedSeerVerdict,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Hiện Kết Quả Soi</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
              <span className="mr-1 text-xs font-medium text-slate-300">Âm thanh:</span>
              <button
                type="button"
                onClick={() => playSound('rooster', 0.8)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Tiếng Gà Gáy (Sáng)</span>
              </button>
              <button
                type="button"
                onClick={() => playSound('crickets', 0.8)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Tiếng Dế Kêu (Đêm)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Tạo phòng ảo Sandbox */
        <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Cấu hình Phòng Ảo Sandbox</h3>
              <p className="text-xs text-slate-400">
                Admin làm Quản trò đứng ngoài, hệ thống tự tạo đủ {sandboxSettings.maxPlayers} NPC chia bài theo bộ vai trò bên dưới. Không lưu lịch sử vào Supabase thật.
              </p>
            </div>
            <button
              type="button"
              disabled={!isCountMatched || creating}
              onClick={() => onCreateSandboxRoom(sandboxSettings)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4" />
              <span>{creating ? 'Đang tạo phòng ảo...' : 'Tạo Phòng Ảo & Vào Test Ngay'}</span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <RoleDeckConfigurator settings={sandboxSettings} onChange={setSandboxSettings} />
        </div>
      )}

      {/* Nút đóng nhanh hiệu ứng đang preview */}
      {activeScene && (
        <button
          type="button"
          onClick={() => setActiveScene(null)}
          className="fixed right-5 top-5 z-[70] inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/90 px-4 py-2 text-xs font-bold text-white shadow-xl backdrop-blur hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
          <span>Đóng hiệu ứng</span>
        </button>
      )}

      <AnimatePresence>
        {activeScene?.kind === 'deal' && (
          <RoleDealScene
            key="preview-deal"
            roomState={mockRoomState}
            reduceMotion={reduceMotion}
            onClose={() => setActiveScene(null)}
          />
        )}
        {activeScene?.kind === 'night' && (
          <NightFallScene
            key="preview-night"
            dayNumber={activeScene.dayNumber}
            reduceMotion={reduceMotion}
          />
        )}
        {activeScene?.kind === 'morning' && (
          <DaybreakScene
            key="preview-morning"
            roomState={mockRoomState}
            reduceMotion={reduceMotion}
          />
        )}
        {activeScene?.kind === 'death' && (
          <DeathScene
            key="preview-death"
            cause={activeScene.cause}
            dayNumber={activeScene.dayNumber}
            reduceMotion={reduceMotion}
            onClose={() => setActiveScene(null)}
          />
        )}
        {activeScene?.kind === 'banner' && (
          <PhaseBanner
            key="preview-banner"
            kind={activeScene.bannerKind}
            durationSec={activeScene.bannerKind === 'voting' ? 60 : 150}
            reduceMotion={reduceMotion}
          />
        )}
      </AnimatePresence>

      {activeScene?.kind === 'roleEffect' && (
        <RoleTargetEffect
          key={`preview-role-${activeScene.effectKind}`}
          kind={activeScene.effectKind}
          targetUserId={activeScene.targetUserId}
          reduceMotion={reduceMotion}
          onDone={() => setActiveScene(null)}
        />
      )}
      {activeScene?.kind === 'seerReveal' && (
        <SeerRevealEffect
          key="preview-reveal"
          targetUserId={activeScene.targetUserId}
          targetName="Mục tiêu mẫu #1"
          verdict={activeScene.verdict}
          reduceMotion={reduceMotion}
          onDone={() => setActiveScene(null)}
        />
      )}

      <SoundToggle />
    </div>
  );
}
