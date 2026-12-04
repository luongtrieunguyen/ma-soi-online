import { useState, type FormEvent } from 'react';
import { Moon, Sparkles, UserCheck } from 'lucide-react';
import type { UserProfile } from '@shared/index';
import { clearSessionIds, getSavedSessionIds, loginUser } from '../services/api';

interface LoginPageProps {
  onLoggedIn: (user: UserProfile) => void;
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const saved = getSavedSessionIds();
  const [displayName, setDisplayName] = useState(saved.displayName ?? '');
  const [useSavedId, setUseSavedId] = useState(Boolean(saved.userId));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (clean.length < 2 || clean.length > 24) {
      setError('Tên hiển thị cần dài từ 2 đến 24 ký tự.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await loginUser(clean, useSavedId && saved.userId ? saved.userId : undefined);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSavedAccount = () => {
    clearSessionIds();
    setUseSavedId(false);
    setDisplayName('');
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-rose-600 shadow-lg shadow-indigo-500/25">
            <Moon className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Ma Sói Online</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Nhập tên hiển thị để hệ thống cấp ID định danh & lưu lịch sử đấu vào cơ sở dữ liệu.
          </p>
        </div>

        {saved.userId && useSavedId && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-indigo-200">
              <UserCheck className="h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <div className="font-medium">Đã lưu ID trước đó</div>
                <div className="font-mono text-[11px] text-indigo-300/80">
                  {saved.userId.slice(0, 8)}...
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetSavedAccount}
              className="rounded-lg px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              Tạo ID mới
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-slate-300">
              Tên người chơi
            </label>
            <input
              id="displayName"
              type="text"
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ví dụ: Sói Đêm, Thám Tử..."
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/25"
              autoFocus
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'Đang kết nối...' : 'Vào Sảnh Chơi'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
