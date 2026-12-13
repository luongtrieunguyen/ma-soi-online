import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Eye,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatChannelType, ChatMessage, SanitizedRoomState } from '@shared/index';
import { isDayPhaseClient, isNightPhaseClient } from '../../utils/roleHelpers';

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
  const viewable = roomState.viewableChatChannels ?? allowed;
  const [selectedChannel, setSelectedChannel] = useState<ChatChannelType>(
    allowed[0] ?? viewable[0] ?? 'public',
  );
  const [dmTargetUserId, setDmTargetUserId] = useState<string>('');
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeChannel = viewable.includes(selectedChannel)
    ? selectedChannel
    : (allowed[0] ?? viewable[0] ?? 'public');
  const canSendInActiveChannel = allowed.includes(activeChannel);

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
      return !p.isAlive && !p.isSpectatorModerator && !p.isSpectator;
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
    if (!clean || !canSendInActiveChannel) return;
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

  const isDay = isDayPhaseClient(roomState.phase);

  return (
    <aside
      className={`flex h-[620px] flex-col overflow-hidden rounded-2xl border backdrop-blur-xl transition-colors duration-300 ${
        isDay
          ? 'border-slate-200 bg-white shadow-sm'
          : 'border-white/10 bg-slate-900/85'
      }`}
    >
      {/* Khu vực Voice làm chính */}
      <div
        className={`space-y-2.5 border-b p-4 ${
          isDay ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/60'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              isMicOn
                ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                : isDay
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
            }`}
          >
            {isMicOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-slate-400" />}
            <span>
              {isMicOn
                ? isMicUnlimited
                  ? 'Đang nói'
                  : `Đang nói (${micRemainingSec}s)`
                : isMicUnlimited
                  ? 'Bật Mic'
                  : `Bật Mic (${roomState.settings.micDurationSec}s)`}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            className={`rounded-xl border p-2.5 transition ${
              isDeafened
                ? isDay
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                : isDay
                  ? 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title={isDeafened ? 'Bật loa' : 'Tắt loa'}
          >
            {isDeafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {isMicOn && (
          <div
            className={`h-1.5 w-full overflow-hidden rounded-full ${
              isDay ? 'bg-slate-200' : 'bg-slate-800'
            }`}
          >
            <div
              className="h-full bg-emerald-400 transition-all duration-200"
              style={{ width: `${micProgressPct}%` }}
            />
          </div>
        )}

        {voiceError && (
          <p className={`text-[11px] font-medium ${isDay ? 'text-amber-700' : 'text-amber-300'}`}>
            {voiceError}
          </p>
        )}

        <div
          className={`flex items-center justify-between text-[10px] ${
            isDay ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          <span>
            Relay Voice:{' '}
            {hasTurn ? (
              <strong className={isDay ? 'text-emerald-600' : 'text-emerald-300'}>Ổn định</strong>
            ) : (
              <strong className={isDay ? 'text-amber-600' : 'text-amber-300'}>
                Chỉ LAN (không thể cho 4G/khác mạng)
              </strong>
            )}
          </span>
          {hasFailedPeer && (
            <span className={`font-semibold ${isDay ? 'text-rose-600' : 'text-rose-300'}`}>
              Không thể kết nối
            </span>
          )}
        </div>
      </div>

      {/* Tabs Kênh Chat */}
      <div
        className={`flex gap-1 overflow-x-auto border-b px-3 py-2 ${
          isDay ? 'border-slate-200' : 'border-white/10'
        }`}
      >
        {viewable.map((ch) => {
          const isReadOnly = !allowed.includes(ch);
          return (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedChannel(ch)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                activeChannel === ch
                  ? 'bg-indigo-500 text-white'
                  : isDay
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {CHANNEL_LABELS[ch]}
              {isReadOnly ? ' (Chỉ xem)' : ''}
            </button>
          );
        })}
      </div>

      {/* Chọn đối tượng cho chat 1vs1 */}
      {needTargetSelect && targetCandidates.length > 0 && (
        <div
          className={`border-b px-3 py-2 ${
            isDay ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/40'
          }`}
        >
          <select
            value={resolvedTargetId}
            onChange={(e) => setDmTargetUserId(e.target.value)}
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
              isDay
                ? 'border-slate-300 bg-white text-slate-900'
                : 'border-white/15 bg-slate-900 text-white'
            }`}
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
            🌙 Màn đêm buông xuống, tất cả mọi người đều đi ngủ cả rồi.
          </div>
        )}

        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
            <MessageSquare className="mb-2 h-6 w-6 opacity-50" />
            <span>Chưa có ai lên tiếng...</span>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderUserId === roomState.myUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span
                  className={`mb-0.5 inline-flex items-center gap-1 text-[10px] font-semibold ${
                    msg.senderIsSpectator ? 'italic ' : ''
                  }${isDay ? 'text-slate-500' : 'text-slate-400'}`}
                >
                  {msg.senderIsSpectator && <Eye className="h-3 w-3 shrink-0" />}
                  <span>{msg.senderLabel}</span>
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 leading-relaxed ${
                    isMine
                      ? 'bg-indigo-500 text-white'
                      : isDay
                        ? 'border border-slate-200 bg-slate-100 text-slate-800'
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
        className={`flex items-center gap-2 border-t p-3 ${
          isDay ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/70'
        }`}
      >
        <input
          type="text"
          maxLength={500}
          disabled={!canSendInActiveChannel}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            !canSendInActiveChannel
              ? activeChannel === 'public' && !roomState.myIsAlive && !roomState.myIsModerator
                ? roomState.myIsSpectator
                  ? 'Bạn đang xem trận - chỉ xem Chat Chung, hãy chọn kênh Người Chết để chat.'
                  : 'Bạn đã chết - chỉ xem Chat Chung, hãy chọn kênh Người Chết để chat.'
                : 'Hiện không thể nhắn ở kênh này...'
              : `Nhắn vào ${CHANNEL_LABELS[activeChannel]}...`
          }
          className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none focus:border-indigo-400 disabled:opacity-50 ${
            isDay
              ? 'border-slate-300 bg-white text-slate-900 placeholder-slate-400'
              : 'border-white/10 bg-slate-900 text-white placeholder-slate-500'
          }`}
        />
        <button
          type="submit"
          disabled={!canSendInActiveChannel || !draft.trim()}
          className="rounded-xl bg-indigo-500 p-2 text-white transition hover:bg-indigo-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
