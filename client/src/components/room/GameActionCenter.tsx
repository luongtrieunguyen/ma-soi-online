import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  LogOut,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trophy,
  Vote,
  Zap,
} from 'lucide-react';
import {
  ROLE_MAP,
  type GamePhase,
  type SanitizedRoomState,
} from '@shared/index';
import { RoleAvatar } from '../roles/RoleAvatar';
import { getFactionWinLabel, getRoleName, isDayPhaseClient, isNightPhaseClient } from '../../utils/roleHelpers';

interface GameActionCenterProps {
  roomState: SanitizedRoomState;
  onNightAction: (payload: {
    targetUserIds: string[];
    actionMode?: string;
    witchAction?: 'heal' | 'poison' | 'both' | 'none';
    healVictim?: boolean;
    poisonTargetId?: string | null;
    chosenFaction?: 'VILLAGER' | 'WEREWOLF';
  }) => void;
  onDayAction: (targetUserId?: string) => void;
  onVote: (targetUserId: string | null) => void;
  onToggleSkipSpeaking: () => void;
  onModAdvancePhase: (targetPhase?: GamePhase) => void;
  onPlayAgain: () => void;
  onOpenEditRoles: () => void;
  onLeaveRoom: () => void;
}

export function GameActionCenter({
  roomState,
  onNightAction,
  onDayAction,
  onVote,
  onToggleSkipSpeaking,
  onModAdvancePhase,
  onPlayAgain,
  onOpenEditRoles,
  onLeaveRoom,
}: GameActionCenterProps) {
  const [hideRole, setHideRole] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [selectedActionMode, setSelectedActionMode] = useState<string>('');
  const [daySelectedTarget, setDaySelectedTarget] = useState<string>('');
  const [witchHeal, setWitchHeal] = useState(false);
  const [witchPoisonTarget, setWitchPoisonTarget] = useState<string | null>(null);
  const [prevPhaseKey, setPrevPhaseKey] = useState(`${roomState.phase}-${roomState.dayNumber}`);

  const currentPhaseKey = `${roomState.phase}-${roomState.dayNumber}`;
  if (currentPhaseKey !== prevPhaseKey) {
    setPrevPhaseKey(currentPhaseKey);
    setSelectedTargets([]);
    setSelectedActionMode('');
    setDaySelectedTarget('');
    setWitchHeal(false);
    setWitchPoisonTarget(null);
  }

  const myPlayer = roomState.players.find((p) => p.userId === roomState.myUserId);
  const isHost = Boolean(myPlayer?.isHost);
  const isDay = isDayPhaseClient(roomState.phase);
  const myRoleDef = roomState.myRoleId ? ROLE_MAP[roomState.myRoleId] : undefined;
  const prompt = roomState.nightPrompt;
  const dayPrompt = roomState.dayPrompt;

  const activeModeObj = prompt?.actionModes?.find((m) => m.id === selectedActionMode)
    ?? prompt?.actionModes?.[0]
    ?? null;
  const maxTargets = activeModeObj
    ? activeModeObj.maxTargets
    : prompt?.actionType === 'select_two'
      ? 2
      : 1;
  const minTargets = activeModeObj ? activeModeObj.minTargets : 1;

  const toggleTargetSelection = (userId: string, maxSelect: number) => {
    if (maxSelect <= 0) return;
    setSelectedTargets((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      if (maxSelect === 1) return [userId];
      if (prev.length >= maxSelect) return [...prev.slice(1), userId];
      return [...prev, userId];
    });
  };

  const getPlayerName = (userId: string | null | undefined) =>
    roomState.players.find((p) => p.userId === userId)?.displayName ?? 'Không rõ';

  // Kết quả soi của Tiên Tri (có verdict) giờ hiện bằng 👍/👎 trên thẻ người chơi, không ghi chú ở đây nữa
  const investigationNotes = roomState.seerHistory.filter((item) => !item.verdict);

  return (
    // flex + order-first: các bảng cần thao tác (đêm / bỏ phiếu / kỹ năng) luôn nằm trên cùng
    <div className="flex flex-col gap-4">
      {roomState.myIsSpectator && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs ${
            isDay
              ? 'border-purple-300 bg-purple-50 text-purple-900 shadow-sm'
              : 'border-purple-400/35 bg-purple-950/35 text-purple-200'
          }`}
        >
          👀 <strong>Chế độ xem trận:</strong> Bạn có thể xem Chat Chung, nghe thoại ban ngày và trò chuyện ở kênh{' '}
          <strong>👻 Người Chết</strong>. Nếu phòng còn thiếu chỗ sau khi kết thúc ván, bạn sẽ tự động được đẩy lên ghế người chơi!
        </div>
      )}

      {/* Thẻ vai trò cá nhân */}
      {myRoleDef && !roomState.myIsModerator && (
        <div
          className={`rounded-2xl border p-4 ${
            isDay
              ? 'border-indigo-200 bg-white shadow-sm'
              : 'border-indigo-400/25 bg-slate-900/80'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {hideRole ? (
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
                    isDay
                      ? 'border-slate-200 bg-slate-100 text-slate-500'
                      : 'border-white/10 bg-slate-950 text-slate-500'
                  }`}
                >
                  ?
                </div>
              ) : (
                <RoleAvatar roleId={myRoleDef.id} size="md" />
              )}
              <div>
                <div
                  className={`text-[11px] uppercase tracking-wider ${
                    isDay ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Vai trò của bạn
                </div>
                <div className={`text-base font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>
                  {hideRole ? '••••••••' : myRoleDef.name}
                </div>
                {!hideRole && (
                  <p className={`text-xs ${isDay ? 'text-slate-600' : 'text-slate-300'}`}>
                    {myRoleDef.shortDesc}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setHideRole((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                isDay
                  ? 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {hideRole ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              <span>{hideRole ? 'Hiện bài' : 'Ẩn bài'}</span>
            </button>
          </div>

          {!hideRole && investigationNotes.length > 0 && (
            <div
              className={`mt-3 border-t pt-2.5 text-xs ${
                isDay ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div className={`mb-1 font-semibold ${isDay ? 'text-sky-700' : 'text-sky-300'}`}>
                Lịch sử soi bài / Điều tra:
              </div>
              <div className="flex flex-wrap gap-2">
                {investigationNotes.map((item, idx) => (
                  <span
                    key={`${item.night}-${item.targetUserId}-${idx}`}
                    className={`rounded-lg px-2.5 py-1 ${
                      isDay ? 'bg-sky-100 text-sky-900' : 'bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    Đêm {item.night}: {getPlayerName(item.targetUserId)} →{' '}
                    <strong>{item.resultLabel}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {!hideRole && roomState.privateNotices.length > 0 && (
            <div
              className={`mt-3 space-y-1 border-t pt-2.5 text-xs ${
                isDay ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 font-semibold ${
                  isDay ? 'text-purple-700' : 'text-purple-300'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Thông tin mật của riêng bạn:</span>
              </div>
              {roomState.privateNotices.map((note, idx) => (
                <div key={idx} className={isDay ? 'text-purple-800' : 'text-purple-200'}>
                  {note}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bảng thông báo Quản trò */}
      <div
        className={`rounded-2xl border p-4 ${
          isDay ? 'border-slate-200 bg-white shadow-sm' : 'border-white/10 bg-slate-900/70'
        }`}
      >
        <div
          className={`mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider ${
            isDay ? 'text-amber-600' : 'text-amber-300'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Diễn biến ván đấu</span>
        </div>
        <div
          className={`max-h-32 space-y-1 overflow-y-auto pr-1 text-xs ${
            isDay ? 'text-slate-700' : 'text-slate-200'
          }`}
        >
          {roomState.systemAnnouncements.map((msg, index) => (
            <div key={index} className="leading-relaxed">
              {msg}
            </div>
          ))}
        </div>
      </div>

      {/* Kỹ năng Ban Ngày Đợt 2 (Xạ Thủ, Thị Trưởng, Hoa Bé Con, Hòa Bình, Thợ Rèn, Sói Hắc Ám) */}
      {dayPrompt && !dayPrompt.alreadyUsedToday && (
        <div
          className={`order-first space-y-3 rounded-2xl border p-4 ${
            isDay
              ? 'border-sky-300 bg-sky-50/90 shadow-sm'
              : 'border-sky-400/35 bg-sky-950/30'
          }`}
        >
          <div
            className={`flex items-center gap-2 text-sm font-bold ${
              isDay ? 'text-sky-700' : 'text-sky-300'
            }`}
          >
            <Zap className="h-4 w-4" />
            <span>{dayPrompt.title}</span>
          </div>
          <p className={`text-xs ${isDay ? 'text-slate-600' : 'text-slate-300'}`}>
            {dayPrompt.instruction}
          </p>

          {dayPrompt.actionKind === 'activate_self' ? (
            <button
              type="button"
              onClick={() => onDayAction()}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white hover:bg-sky-400"
            >
              Kích hoạt ngay
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {dayPrompt.validTargetIds.map((uid) => (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => setDaySelectedTarget(uid)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      daySelectedTarget === uid
                        ? isDay
                          ? 'border-sky-500 bg-sky-500 text-white'
                          : 'border-sky-400 bg-sky-500/25 text-white'
                        : isDay
                          ? 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                          : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {getPlayerName(uid)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!daySelectedTarget}
                onClick={() => {
                  if (daySelectedTarget) onDayAction(daySelectedTarget);
                }}
                className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white hover:bg-sky-400 disabled:opacity-40"
              >
                Xác nhận hành động
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bảng thao tác ban đêm / Thợ Săn trên máy người chơi */}
      {prompt && (
        <div
          className={`order-first space-y-4 rounded-2xl border p-5 ${
            isDay
              ? 'border-indigo-300 bg-indigo-50/90 shadow-sm'
              : 'border-indigo-400/40 bg-indigo-950/40'
          }`}
        >
          <div>
            <h3 className={`text-base font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>
              {prompt.title}
            </h3>
            <p className={`mt-1 text-xs ${isDay ? 'text-indigo-700' : 'text-indigo-200'}`}>
              {prompt.instruction}
            </p>
          </div>

          {prompt.alreadySubmitted ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>Bạn đã xác nhận thao tác trong pha này. Hãy chờ người khác hoàn tất.</span>
            </div>
          ) : prompt.actionType === 'choose_faction' ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  onNightAction({ targetUserIds: [], chosenFaction: 'VILLAGER' })
                }
                className="rounded-xl border border-sky-400/40 bg-sky-500/15 p-3 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                Theo Phe Dân Làng
              </button>
              <button
                type="button"
                onClick={() =>
                  onNightAction({ targetUserIds: [], chosenFaction: 'WEREWOLF' })
                }
                className="rounded-xl border border-red-400/40 bg-red-500/15 p-3 text-xs font-bold text-red-200 hover:bg-red-500/25"
              >
                Theo Phe Ma Sói
              </button>
            </div>
          ) : prompt.actionType === 'witch_decision' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <FlaskConical className="h-4 w-4 text-purple-400" />
                  <span>
                    {prompt.bittenVictimId ? (
                      <>
                        Nạn nhân bị Sói cắn đêm nay:{' '}
                        <strong className="text-rose-300">
                          {getPlayerName(prompt.bittenVictimId)}
                        </strong>
                      </>
                    ) : (
                      'Không rõ hoặc không có nạn nhân bị cắn.'
                    )}
                  </span>
                </div>
                {prompt.canUseHeal && (
                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 font-semibold text-emerald-300">
                    <input
                      type="checkbox"
                      checked={witchHeal}
                      onChange={(e) => setWitchHeal(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <span>Dùng Bình Cứu cho {getPlayerName(prompt.bittenVictimId)}</span>
                  </label>
                )}
              </div>

              {prompt.canUsePoison && (
                <div>
                  <div className="mb-2 text-xs font-semibold text-purple-300">
                    Dùng Bình Độc tiêu diệt 1 người (tùy chọn):
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {prompt.validTargetIds.map((uid) => (
                      <button
                        key={uid}
                        type="button"
                        onClick={() =>
                          setWitchPoisonTarget((prev) => (prev === uid ? null : uid))
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          witchPoisonTarget === uid
                            ? 'border-purple-400 bg-purple-500/25 text-white'
                            : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {getPlayerName(uid)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onNightAction({
                    targetUserIds: [],
                    healVictim: witchHeal,
                    poisonTargetId: witchPoisonTarget,
                    witchAction:
                      witchHeal && witchPoisonTarget
                        ? 'both'
                        : witchHeal
                          ? 'heal'
                          : witchPoisonTarget
                            ? 'poison'
                            : 'none',
                  })
                }
                className="rounded-xl bg-purple-500 px-4 py-2 text-xs font-bold text-white hover:bg-purple-400"
              >
                Xác nhận quyết định Phù Thủy
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {prompt.actionModes && prompt.actionModes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {prompt.actionModes.map((mode) => {
                    const isActive = (activeModeObj?.id ?? '') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setSelectedActionMode(mode.id);
                          setSelectedTargets([]);
                        }}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          isActive
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {maxTargets > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {prompt.validTargetIds.map((uid) => {
                    const isSelected = selectedTargets.includes(uid);
                    return (
                      <button
                        key={uid}
                        type="button"
                        onClick={() => toggleTargetSelection(uid, maxTargets)}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                          isSelected
                            ? isDay
                              ? 'border-indigo-500 bg-indigo-500 text-white'
                              : 'border-indigo-400 bg-indigo-500/30 text-white'
                            : isDay
                              ? 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                              : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {getPlayerName(uid)}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={selectedTargets.length < minTargets}
                  onClick={() =>
                    onNightAction({
                      targetUserIds: selectedTargets,
                      ...(activeModeObj ? { actionMode: activeModeObj.id } : {}),
                    })
                  }
                  className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-40"
                >
                  {maxTargets === 0
                    ? `Xác nhận (${activeModeObj?.label ?? 'Thực hiện'})`
                    : `Xác nhận chọn (${selectedTargets.length})`}
                </button>
                {(prompt.roleId === 'robber' || prompt.roleId === 'hunter') && (
                  <button
                    type="button"
                    onClick={() => onNightAction({ targetUserIds: [] })}
                    className={`rounded-xl border px-4 py-2 text-xs font-medium ${
                      isDay
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Bỏ qua
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Màn hình chờ ban đêm cho người đang ngủ */}
      {isNightPhaseClient(roomState.phase) && !prompt && !roomState.myIsModerator && (
        <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
          🌙 Màn đêm yên tĩnh... Có một số người đang bí mật làm gì đó.
        </div>
      )}

      {/* Nút Tiến hành bỏ phiếu sớm trong lúc thảo luận sáng */}
      {roomState.phase === 'DAY_SPEAKING' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
            isDay
              ? 'border-amber-300 bg-amber-50 shadow-sm'
              : 'border-amber-400/25 bg-amber-950/15'
          }`}
        >
          <div className={`text-xs ${isDay ? 'text-slate-700' : 'text-slate-300'}`}>
            <span className={`font-semibold ${isDay ? 'text-amber-800' : 'text-amber-200'}`}>
              Muốn bỏ qua phần thảo luận để bỏ phiếu ngay?
            </span>{' '}
            <span>
              ({roomState.skipSpeakingAgreedUserIds.length}/{roomState.skipSpeakingRequiredCount} người đồng ý)
            </span>
          </div>

          {roomState.myIsAlive && !roomState.myIsModerator && (
            <button
              type="button"
              onClick={onToggleSkipSpeaking}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                roomState.skipSpeakingAgreedUserIds.includes(roomState.myUserId)
                  ? isDay
                    ? 'border border-emerald-500 bg-emerald-100 text-emerald-800'
                    : 'border border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              <Vote className="h-3.5 w-3.5" />
              <span>
                {roomState.skipSpeakingAgreedUserIds.includes(roomState.myUserId)
                  ? 'Đã đồng ý bỏ phiếu ngay'
                  : 'Tiến hành bỏ phiếu'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Bảng Bỏ phiếu ban ngày */}
      {roomState.phase === 'DAY_VOTING' && roomState.myIsAlive && !roomState.myIsModerator && (
        <div
          className={`order-first space-y-3 rounded-2xl border p-5 ${
            isDay
              ? 'border-amber-300 bg-amber-50/90 shadow-sm'
              : 'border-amber-400/35 bg-amber-950/20'
          }`}
        >
          <div
            className={`flex items-center gap-2 text-sm font-bold ${
              isDay ? 'text-amber-700' : 'text-amber-300'
            }`}
          >
            <Vote className="h-4 w-4" />
            <span>Bỏ phiếu treo cổ người tình nghi</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {roomState.players
              .filter((p) => p.isAlive && !p.isSpectatorModerator)
              .map((p) => {
                const isVoted = myPlayer?.votedForUserId === p.userId;
                return (
                  <button
                    key={p.userId}
                    type="button"
                    onClick={() => onVote(isVoted ? null : p.userId)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      isVoted
                        ? isDay
                          ? 'border-amber-500 bg-amber-200 text-slate-950'
                          : 'border-amber-400 bg-amber-500/25 text-white'
                        : isDay
                          ? 'border-slate-200 bg-white text-slate-800 hover:border-amber-400'
                          : 'border-white/10 bg-slate-950/60 text-slate-200 hover:border-amber-400/40'
                    }`}
                  >
                    <span className="truncate">{p.displayName}</span>
                    {p.voteCount > 0 && (
                      <span
                        className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                          isDay
                            ? 'bg-amber-300 text-amber-950'
                            : 'bg-amber-500/25 text-amber-200'
                        }`}
                      >
                        {p.voteCount}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
          <button
            type="button"
            onClick={() => onVote(null)}
            className={`rounded-xl border px-3 py-1.5 text-xs ${
              isDay
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Bỏ phiếu trắng
          </button>
        </div>
      )}

      {/* Bảng Điều Khiển cho Quản Trò đứng ngoài quan sát */}
      {roomState.myIsModerator && roomState.phase !== 'LOBBY' && (
        <div
          className={`order-first space-y-4 rounded-2xl border p-5 ${
            isDay
              ? 'border-amber-300 bg-white shadow-sm'
              : 'border-amber-500/35 bg-slate-900/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex items-center gap-2 text-sm font-bold ${
                isDay ? 'text-amber-700' : 'text-amber-300'
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              <span>Bảng Quản Trò Quan Sát</span>
            </div>
            {roomState.phase !== 'GAME_OVER' && (
              <button
                type="button"
                onClick={() => onModAdvancePhase()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Chuyển pha tiếp theo</span>
              </button>
            )}
          </div>

          {roomState.moderatorTracker && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">
                Tiến độ thao tác ban đêm:
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {roomState.moderatorTracker.map((item) => (
                  <div
                    key={item.userId}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">{item.displayName}</span>
                      <span className="ml-1.5 text-[11px] text-indigo-300">
                        ({getRoleName(item.roleId)})
                      </span>
                      <div className="text-[11px] text-slate-400">{item.selectedSummary}</div>
                    </div>
                    {item.hasNightActionNow ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.isDone
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {item.isDone ? '✅ Đã xong' : '⏳ Chờ'}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">Ngủ</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bảng Tổng Kết Trận Đấu */}
      {roomState.phase === 'GAME_OVER' && roomState.gameOverSummary && (
        <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-slate-900 to-indigo-950/50 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Trophy className="h-8 w-8 text-amber-400" />
              <div>
                <h2 className="text-lg font-bold text-white">
                  {getFactionWinLabel(roomState.gameOverSummary.winningFaction)} Chiến Thắng!
                </h2>
                <p className="text-xs text-slate-300">{roomState.gameOverSummary.reason}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {isHost && (
                <>
                  <button
                    type="button"
                    onClick={onOpenEditRoles}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Tùy chỉnh Role</span>
                  </button>
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Chơi lại</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Outgame</span>
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {roomState.players
              .filter((p) => !p.isSpectatorModerator && !p.isSpectator)
              .map((p) => {
                const playedInMatch = Boolean(roomState.gameOverSummary?.revealedRoles[p.userId]);
                const isWinner = roomState.gameOverSummary?.winnerUserIds.includes(p.userId);
                const roleId = roomState.gameOverSummary?.revealedRoles[p.userId] ?? p.revealedRoleId;
                const delta = roomState.gameOverSummary?.rankDeltas[p.userId] ?? 0;
                return (
                  <div
                    key={p.userId}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                      !playedInMatch
                        ? 'border-indigo-400/30 bg-indigo-500/10'
                        : isWinner
                          ? 'border-emerald-400/40 bg-emerald-500/10'
                          : 'border-white/10 bg-slate-950/60'
                    }`}
                  >
                    <div>
                      <span className="font-bold text-white">{p.displayName}</span>
                      {playedInMatch && (
                        <span className="ml-2 text-indigo-300">{getRoleName(roleId)}</span>
                      )}
                    </div>
                    {playedInMatch ? (
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isWinner
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {isWinner ? 'Thắng' : 'Thua'}
                        </span>
                        <span className="font-mono text-[11px] text-amber-300">
                          {delta >= 0 ? `+${delta}` : delta} pts
                        </span>
                      </div>
                    ) : (
                      <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                        Chờ ván mới
                      </span>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
