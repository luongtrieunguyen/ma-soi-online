import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogIn, Moon, UserPlus } from 'lucide-react';
import {
  validatePasswordInput,
  validateUsernameInput,
  type UserProfile,
} from '@shared/index';
import { getSavedUsername, loginUser, registerUser } from '../services/api';

interface LoginPageProps {
  onLoggedIn: (user: UserProfile) => void;
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(() => getSavedUsername());
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    if (nextMode === 'register') {
      setConfirmPassword('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const usernameError = validateUsernameInput(username);
    if (usernameError) {
      setError(usernameError);
      return;
    }

    const passwordError = validatePasswordInput(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'register'
          ? await registerUser(username, password)
          : await loginUser(username, password);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setLoading(false);
    }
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
            Đăng nhập hoặc đăng ký tài khoản bằng tên người dùng duy nhất và mật khẩu.
          </p>
        </div>

        {/* Tab chuyển Đăng nhập / Đăng ký */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-slate-950/60 p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-indigo-500 text-white shadow'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Đăng nhập</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-indigo-500 text-white shadow'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Đăng ký</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-300">
              Tên người dùng
            </label>
            <input
              id="username"
              type="text"
              maxLength={24}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ví dụ: SoiDem99"
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/25"
              autoFocus
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {mode === 'register'
                ? '3–24 ký tự viết liền không dấu cách (a-z, A-Z, 0-9, _). Phân biệt chữ hoa/thường.'
                : 'Nhập chính xác tên tài khoản đã đăng ký (phân biệt chữ hoa/thường).'}
            </p>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-300">
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                maxLength={64}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ít nhất 4 ký tự"
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-3 pl-4 pr-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-1.5 block text-sm font-medium text-slate-300"
              >
                Nhập lại mật khẩu
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                maxLength={64}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/25"
              />
            </div>
          )}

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
            {mode === 'register' ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            <span>
              {loading
                ? 'Đang xử lý...'
                : mode === 'register'
                  ? 'Đăng ký & Vào Sảnh'
                  : 'Đăng nhập'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
