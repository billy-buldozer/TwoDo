import { useState, type FormEvent } from 'react';
import { Heart, Lock, Sparkles, User as UserIcon } from 'lucide-react';
import { authApi } from '../lib/api';
import type { MeResponse } from '../types';

interface LoginScreenProps {
  onSuccess: (me: MeResponse) => void;
}

const QUICK_ACCOUNTS = [
  { username: 'antoni', label: 'Antoni', emoji: '🦊' },
  { username: 'partnerka', label: 'Kochanie', emoji: '🐰' },
];

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('partnerka');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.login(username, password);
      onSuccess(res.me);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zalogować.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh planaway-bg flex flex-col items-center justify-center px-5 py-10 pt-safe pb-safe">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-[28px] ios-glass mb-4 animate-float">
            <div className="w-14 h-14 rounded-2xl bg-[#3B6EF6] flex items-center justify-center shadow-md shadow-[#3B6EF6]/35">
              <Heart className="w-7 h-7 text-white fill-white/95" />
            </div>
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-[#111827]">
            Two<span className="text-[#3B6EF6]">Do</span>
          </h1>
          <p className="font-editorial italic text-xl text-[#6B7280] mt-1">
            nasz planer na każdy dzień
          </p>
        </div>

        <form onSubmit={handleSubmit} className="ios-card rounded-[30px] p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF] mb-2.5">
              Kto się loguje?
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_ACCOUNTS.map((acc) => {
                const active = username.toLowerCase() === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => setUsername(acc.username)}
                    className={`flex items-center justify-center gap-2 py-3 px-3 rounded-2xl border text-sm font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#DCE8FD] text-[#2554D6] border-[#B8D0FB] shadow-xs'
                        : 'bg-[#F6F7FB] border-transparent text-[#6B7280] hover:bg-[#EDF1F8]'
                    }`}
                  >
                    <span className="text-lg">{acc.emoji}</span>
                    <span>{acc.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#6B7280] ml-1">Login</span>
              <div className="mt-1 relative">
                <UserIcon className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F6F7FB] border border-slate-200/70 text-sm font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6EF6]/30 focus:bg-white"
                  placeholder="antoni lub partnerka"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#6B7280] ml-1">Hasło</span>
              <div className="mt-1 relative">
                <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F6F7FB] border border-slate-200/70 text-sm font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6EF6]/30 focus:bg-white"
                  placeholder="••••••••"
                />
              </div>
            </label>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-[#3B6EF6] text-white font-semibold text-sm shadow-lg shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] active:scale-[0.99] transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Logowanie...' : 'Wejdź do TwoDo'}
          </button>

          <p className="text-center text-[11px] text-[#9CA3AF]">
            Prywatny dostęp przez Tailscale • Lokalnie: <code className="font-semibold text-[#374151]">twodo123</code>
          </p>
        </form>
      </div>
    </div>
  );
}
