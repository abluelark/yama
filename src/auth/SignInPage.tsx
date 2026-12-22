import { useState } from 'react';
import type { FormEvent } from 'react';
import { subsonicApi } from '../api/client';
import { queryClient } from '../api/queryClient';
import { createSession, saveSession, useAuthStore } from './session';

const FIELD = 'w-full rounded-lg border border-white/10 bg-canvas/60 px-3.5 py-3 text-base text-ink placeholder:text-muted focus:border-accent/60 focus:outline-none md:text-sm';

export function SignInPage() {
  const notice = useAuthStore((state) => state.notice);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const session = createSession(user.trim(), password);
      await subsonicApi.ping(session);
      queryClient.clear();
      saveSession(session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'You could not be signed in.');
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-5 text-ink">
      <form onSubmit={(event) => void signIn(event)} className="w-full max-w-sm rounded-2xl border border-white/8 bg-panel/70 p-7 shadow-2xl shadow-black/40">
        <p className="text-xs font-bold tracking-[0.24em] uppercase">Yama<span className="text-accent">.</span></p>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-muted">Use your music server account.</p>
        {notice && !error && <p className="mt-4 text-xs text-accent" role="status">{notice}</p>}
        <label htmlFor="sign-in-user" className="mt-6 mb-2 block text-xs font-medium text-muted">Username</label>
        <input id="sign-in-user" name="username" value={user} onChange={(event) => setUser(event.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus required className={FIELD} />
        <label htmlFor="sign-in-password" className="mt-4 mb-2 block text-xs font-medium text-muted">Password</label>
        <input id="sign-in-password" name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required className={FIELD} />
        {error && <p className="mt-4 text-xs text-red-300" role="alert">{error}</p>}
        <button type="submit" disabled={busy || !user.trim() || !password} className="mt-6 w-full rounded-full bg-accent px-5 py-3 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40">
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
