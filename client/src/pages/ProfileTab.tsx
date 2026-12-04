import { useCallback, useEffect, useState } from 'react';
import { Award, Check, Copy, History, RefreshCw, Save, Trophy, User } from 'lucide-react';
import type { UserProfile, UserProfileWithHistory } from '@shared/index';
import { fetchUserProfile, updateUserProfile } from '../services/api';
import { getAvatarGradient, getFactionWinLabel, getRoleName } from '../utils/roleHelpers';

interface ProfileTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

const AVATAR_KEYS = [
  'avatar-1',
  'avatar-2',
  'avatar-3',
  'avatar-4',
  'avatar-5',
  'avatar-6',
  'avatar-7',
  'avatar-8',
];

export function ProfileTab({ user, onUserUpdated }: ProfileTabProps) {
  const [profile, setProfile] = useState<UserProfileWithHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [editingName, setEditingName] = useState(user.displayName);
  const [selectedAvatar, setSelectedAvatar] = useState(user.avatarKey);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchUserProfile(user.id)
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setEditingName(data.displayName);
        setSelectedAvatar(data.avatarKey);
      })
      .catch(() => {
        if (!active) return;
        setProfile({
          ...user,
          winRate:
            user.gamesPlayed > 0 ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : 0,
          recentMatches: [],
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, refreshNonce]);

  const triggerRefresh = useCallback(() => {
    setLoading(true);
    setRefreshNonce((n) => n + 1);
  }, []);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveProfile = async () => {
    const clean = editingName.trim();
    if (clean.length < 2 || clean.length > 24) {
      setFeedback('Tên hiển thị phải từ 2 đến 24 ký tự.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateUserProfile(user.id, {
        displayName: clean,
        avatarKey: selectedAvatar,
      });
      onUserUpdated(updated);
      setFeedback('Đã lưu thông tin hồ sơ.');
      triggerRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    } finally {
      setSaving(false);
    }
  };

  const stats = profile ?? {
    ...user,
    winRate: user.gamesPlayed > 0 ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : 0,
    recentMatches: [],
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Card thông tin cá nhân */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${getAvatarGradient(
                  selectedAvatar,
                )} text-xl font-bold text-white shadow-lg`}
              >
                {editingName.trim().charAt(0).toUpperCase() || <User className="h-6 w-6" />}
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">{stats.displayName}</h2>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono">ID: {stats.id}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyId()}
                    className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-slate-300 transition hover:bg-white/10"
                  >
                    {copiedId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId ? 'Đã chép' : 'Chép ID'}</span>
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={triggerRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Đổi tên hiển thị
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveProfile()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
                </button>
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium text-slate-400">Chọn màu Avatar</span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedAvatar(key)}
                    className={`h-9 w-9 rounded-xl bg-gradient-to-br ${getAvatarGradient(key)} transition ${
                      selectedAvatar === key
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-105'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    aria-label={key}
                  />
                ))}
              </div>
            </div>

            {feedback && (
              <p className="text-xs font-medium text-indigo-300">{feedback}</p>
            )}
          </div>
        </div>

        {/* Thống kê Rank & Số ván */}
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-slate-900/75 p-5">
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              <span>Điểm Rank</span>
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">{stats.rankPoints}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-emerald-300">
              <Award className="h-3.5 w-3.5" />
              <span>Tỉ lệ thắng</span>
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white">{stats.winRate}%</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
            <div className="text-xs text-slate-400">Tổng số ván</div>
            <div className="mt-1.5 text-2xl font-bold text-white">{stats.gamesPlayed}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
            <div className="text-xs text-slate-400">Số ván thắng</div>
            <div className="mt-1.5 text-2xl font-bold text-white">{stats.gamesWon}</div>
          </div>
        </div>
      </div>

      {/* Lịch sử đấu gần đây */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-indigo-400" />
          <h3 className="text-base font-semibold text-white">Lịch sử các ván gần đây</h3>
        </div>

        {stats.recentMatches.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            Chưa có lịch sử ván đấu nào. Hãy tham gia một phòng để bắt đầu!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="pb-2.5 pr-4">Phòng</th>
                  <th className="pb-2.5 pr-4">Vai trò</th>
                  <th className="pb-2.5 pr-4">Phe thắng</th>
                  <th className="pb-2.5 pr-4">Kết quả</th>
                  <th className="pb-2.5 text-right">Điểm Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {stats.recentMatches.map((m) => (
                  <tr key={m.matchId} className="text-slate-200">
                    <td className="py-3 pr-4 font-medium">{m.roomName}</td>
                    <td className="py-3 pr-4">{getRoleName(m.roleId)}</td>
                    <td className="py-3 pr-4 text-xs text-slate-300">
                      {getFactionWinLabel(m.winningFaction)}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          m.isWinner
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {m.isWinner ? 'Thắng' : 'Thua'}
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono text-xs text-slate-300">
                      {m.rankDelta >= 0 ? `+${m.rankDelta}` : m.rankDelta}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
