/**
 * Local (offline) authentication for OmniWealth.
 *
 * Used ONLY when Supabase env vars are not configured. Accounts and the active
 * session live in localStorage on this device so the app is usable immediately
 * without any backend. This is convenience-grade auth, not a security boundary:
 * configure Supabase (.env.local) for real authentication and cross-device sync.
 */

import type { Session, User } from '@supabase/supabase-js';

const SESSION_KEY = 'omniwealth-local-session';
const ACCOUNTS_KEY = 'omniwealth-local-accounts';

export interface LocalAccount {
  email: string;
  name: string;
  passHash: string;
  createdAt: string;
}

/** Tiny deterministic hash (FNV-1a based) — local mode only, never sent anywhere. */
function hashLocal(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function readAccounts(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: LocalAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function buildSession(account: LocalAccount): Session {
  const nowSec = Math.floor(Date.now() / 1000);
  const user = {
    id: `local-${hashLocal(account.email)}`,
    aud: 'authenticated',
    role: 'authenticated',
    email: account.email,
    email_confirmed_at: account.createdAt,
    user_metadata: { full_name: account.name, local_mode: true },
    app_metadata: { provider: 'local', providers: ['local'] },
    identities: [],
    created_at: account.createdAt,
  } as unknown as User;

  return {
    access_token: `local.${hashLocal(`${account.email}:session`)}`,
    token_type: 'bearer',
    expires_in: 60 * 60 * 24 * 365,
    expires_at: nowSec + 60 * 60 * 24 * 365,
    refresh_token: `local.${hashLocal(`${account.email}:refresh`)}`,
    user,
  } as unknown as Session;
}

export function getLocalSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    return parsed?.user?.email ? (parsed as Session) : null;
  } catch {
    return null;
  }
}

function persistSession(session: Session): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function signUpLocal(input: {
  email: string;
  password: string;
  name: string;
}): { session: Session | null; error: string | null } {
  const email = input.email.trim().toLowerCase();
  const accounts = readAccounts();
  const existing = accounts.find((a) => a.email === email);
  if (existing) {
    return { session: null, error: 'Email ini sudah terdaftar di perangkat ini. Silakan Sign In.' };
  }
  const account: LocalAccount = {
    email,
    name: input.name.trim() || email.split('@')[0],
    passHash: hashLocal(input.password),
    createdAt: new Date().toISOString(),
  };
  writeAccounts([...accounts, account]);
  const session = buildSession(account);
  persistSession(session);
  return { session, error: null };
}

export function signInLocal(emailInput: string, password: string): { session: Session | null; error: string | null } {
  const email = emailInput.trim().toLowerCase();
  const account = readAccounts().find((a) => a.email === email);
  if (!account) {
    return { session: null, error: 'Akun lokal belum ada di perangkat ini. Klik Sign Up untuk membuatnya, atau pakai "Masuk sebagai Tamu".' };
  }
  if (account.passHash !== hashLocal(password)) {
    return { session: null, error: 'Password lokal salah.' };
  }
  const session = buildSession(account);
  persistSession(session);
  return { session, error: null };
}

export function signInAsGuest(): Session {
  const email = 'tamu@omniwealth.local';
  const accounts = readAccounts();
  let account = accounts.find((a) => a.email === email);
  if (!account) {
    account = {
      email,
      name: 'Tamu OmniWealth',
      passHash: '',
      createdAt: new Date().toISOString(),
    };
    writeAccounts([...accounts, account]);
  }
  const session = buildSession(account);
  persistSession(session);
  return session;
}

export function signOutLocal(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
}
