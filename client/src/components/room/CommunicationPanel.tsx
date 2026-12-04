import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatChannelType, ChatMessage, SanitizedRoomState } from '@shared/index';
import { isNightPhaseClient } from '../../utils/roleHelpers';

interface CommunicationPanelProps {
  roomState: SanitizedRoomState;
  messages: ChatMessage[];
  onSendChat: (channel: ChatChannelType, content: string, targetUserId?: string) => void;
  isMicOn: boolean;
  isMicUnlimited: boolean;
  micRemainingSec: number;
  isDeafened: boolean;
  hasTurn: boolean;
  hasFailedPeer: boolean;
  onToggleDeafen: () => void;
  onToggleMic: () => void;
  voiceError: string | null;
}

const CHANNEL_LABELS: Record<ChatChannelType, string> = {
  public: 'Chat Chung',
  werewolf: '🐺 Kênh Sói',
  night_group: '✨ Nhóm Đêm',
  dm_role: '💬 1vs1 Role',
  dm_mod: '🛡 1vs1 Quản Trò',
  dead: '👻 Người Chết',
};

export function CommunicationPanel({
  roomState,
  messages,
  onSendChat,
  isMicOn,
  isMicUnlimited,
  micRemainingSec,
  isDeafened,
  hasTurn,
  hasFailedPeer,
  onToggleDeafen,
  onToggleMic,
  voiceError,
}: CommunicationPanelProps) {
  const allowed = roomState.allowedChatChannels;
  const [selectedChannel, setSelectedChannel] = useState<ChatChannelType>(
    allowed[0] ?? 'public',
  );
  const [dmTargetUserId, setDmTargetUserId] = useState<string>('');
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeChannel = allowed.includes(selectedChannel)
    ? selectedChannel
    : (allowed[0] ?? 'public');

  const visibleMessages = messages.filter((m) => m.channel === activeChannel);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, activeChannel]);

  const needTargetSelect =
    (activeChannel === 'dm_mod' && roomState.myIsModerator) ||
    (activeChannel === 'dm_role' && roomState.myRoleId === 'medium');

  const targetCandidates = roomState.players.filter((p) => {
    if (p.userId === roomState.myUserId) return false;
    if (activeChannel === 'dm_role' && roomState.myRoleId === 'medium') {
      return !p.isAlive && !p.isSpectatorModerator;
    }
    return !p.isSpectatorModerator;
  });

  const resolvedTargetId =
    dmTargetUserId && targetCandidates.some((c) => c.userId === dmTargetUserId)
      ? dmTargetUserId
      : (targetCandidates[0]?.userId ?? '');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSendChat(
      activeChannel,
      clean,
      needTargetSelect && resolvedTargetId ? resolvedTargetId : undefined,
    );
    setDraft('');
  };

  const micProgressPct = isMicOn
    ? isMicUnlimited
      ? 100
      : roomState.settings.micDurationSec > 0
        ? Math.min(100, Math.round((micRemainingSec / roomState.settings.micDurationSec) * 100))
        : 0
    : 0;

  return (
    <aside className="flex h-[620px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/85 backdrop-blur-xl">
      {/* Khu vực Voice làm chính */}
      <div className="border-b border-white/10 bg-slate-950/60 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              isMicOn
                ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
            }`}
          >
            {isMicOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-slate-400" />}
            <span>
              {isMicOn
                ? isMicUnlimited
                  ? 'Đang nói (Vĩnh viễn ∞)'
                  : `Đang nói (${micRemainingSec}s)`
                : isMicUnlimited
                  ? 'Bật Mic (Vĩnh viễn)'
                  : `Bật Mic (${roomState.settings.micDurationSec}s)`}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            className={`rounded-xl border p-2.5 transition ${
              isDeafened
                ? 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title={isDeafened ? 'Bật loa' : 'Tắt loa'}
          >
            {isDeafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {isMicOn && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-emerald-400 transition-all duration-200"
              style={{ width: `${micProgressPct}%` }}
            />
          </div>
        )}

        {voiceError && (
          <p className="text-[11px] font-medium text-amber-300">{voiceError}</p>
        )}

        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span>
            Relay Voice:{' '}
            {hasTurn ? (
              <strong className="text-emerald-300">STUN + TURN (Ổn định từ xa)</strong>
            ) : (
              <strong className="text-amber-300">Chỉ STUN (cần TURN cho 4G/khác mạng)</strong>
            )}
          </span>
          {hasFailedPeer && (
            <span className="font-semibold text-rose-300">P2P lỗi NAT</span>
          )}
        </div>
      </div>

      {/* Tabs Kênh Chat */}
      <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-3 py-2">
        {allowed.map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => setSelectedChannel(ch)}
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              activeChannel === ch
                ? 'bg-indigo-500 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {CHANNEL_LABELS[ch]}
          </button>
        ))}
      </div>

      {/* Chọn đối tượng cho chat 1vs1 */}
      {needTargetSelect && targetCandidates.length > 0 && (
        <div className="border-b border-white/10 bg-slate-950/40 px-3 py-2">
          <select
            value={resolvedTargetId}
            onChange={(e) => setDmTargetUserId(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none"
          >
            {targetCandidates.map((c) => (
              <option key={c.userId} value={c.userId}>
                Nhắn riêng với: {c.displayName}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Danh sách tin nhắn */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {isNightPhaseClient(roomState.phase) && !allowed.includes('public') && (
          <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-200">
            🌙 Ban đêm đã tắt Chat Chung. Chỉ vai trò đặc biệt / Quản trò được dùng kênh chat riêng.
          </div>
        )}

        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
            <MessageSquare className="mb-2 h-6 w-6 opacity-50" />
            <span>Chưa có tin nhắn nào trong kênh này.</span>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderUserId === roomState.myUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-0.5 text-[10px] font-semibold text-slate-400">
                  {msg.senderLabel}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 leading-relaxed ${
                    isMine
                      ? 'bg-indigo-500 text-white'
                      : 'border border-white/10 bg-slate-950/75 text-slate-200'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Form gửi tin nhắn */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-white/10 bg-slate-950/70 p-3"
      >
        <input
          type="text"
          maxLength={500}
          disabled={allowed.length === 0}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            allowed.length === 0
              ? 'Hiện không có kênh chat khả dụng...'
              : `Nhắn vào ${CHANNEL_LABELS[activeChannel]}...`
          }
          className="flex-1 rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400 disabled:opacity-40"
        />
        <button
          type="submit"
          disabled={allowed.length === 0 || !draft.trim()}
          className="rounded-xl bg-indigo-500 p-2 text-white transition hover:bg-indigo-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
