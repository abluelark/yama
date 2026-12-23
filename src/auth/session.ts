import md5 from 'js-md5';
import { create } from 'zustand';

/**
 * Who the browser signs in to the server as.
 *
 * Normally each person signs in, and the browser keeps a salted token, never the password. The
 * operator can instead set a username and password on the container (or in .env.local during
 * development); then everyone who can open Yama uses that account and there is no sign-in page.
 */
export interface Session {
  user: string;
  salt: string;
  token: string;
}

interface YamaRuntimeConfig {
  user?: string;
  pass?: string;
}

declare global {
  interface Window {
    __YAMA_CONFIG__?: YamaRuntimeConfig;
  }
}

const STORAGE_KEY = 'yama-session-v1';

export function createSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Subsonic token authentication: md5(password + salt). */
export function createSession(user: string, password: string, salt = createSalt()): Session {
  return { user, salt, token: md5(password + salt) };
}

export function parseSession(stored: string | null): Session | undefined {
  if (!stored) return undefined;
  try {
    const value = JSON.parse(stored) as Partial<Session> | null;
    if (typeof value?.user !== 'string' || typeof value.salt !== 'string' || typeof value.token !== 'string') return undefined;
    return { user: value.user, salt: value.salt, token: value.token };
  } catch {
    return undefined;
  }
}

function configuredSession(): Session | undefined {
  const user = window.__YAMA_CONFIG__?.user || import.meta.env.VITE_SUBSONIC_USER;
  const password = window.__YAMA_CONFIG__?.pass || import.meta.env.VITE_SUBSONIC_PASS;
  return user && password ? createSession(user, password) : undefined;
}

function savedSession(): Session | undefined {
  try {
    return parseSession(localStorage.getItem(STORAGE_KEY));
  } catch {
    return undefined;
  }
}

interface AuthState {
  session?: Session;
  /** The account comes from the server's configuration, so there is nothing to sign out of. */
  managed: boolean;
  /** Shown on the sign-in page after the server rejected a saved session. */
  notice?: string;
}

const configured = configuredSession();

export const useAuthStore = create<AuthState>(() => ({
  session: configured ?? savedSession(),
  managed: configured !== undefined,
}));

export function saveSession(session: Session): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Without storage, the session lasts until the page closes.
  }
  useAuthStore.setState({ session, notice: undefined });
}

export function clearSession(notice?: string): void {
  if (useAuthStore.getState().managed) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
  useAuthStore.setState({ session: undefined, notice });
}
