import { beforeEach, describe, expect, it } from 'vitest';
import {
  getLocalSession,
  signInAsGuest,
  signInLocal,
  signOutLocal,
  signUpLocal,
} from './localAuth';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, String(value)); },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
});

describe('localAuth (offline mode)', () => {
  it('signs up a new local account and persists the session', () => {
    const result = signUpLocal({ email: 'Budi@Example.com', password: 'Rahasia123!', name: 'Budi' });
    expect(result.error).toBeNull();
    expect(result.session?.user.email).toBe('budi@example.com');
    expect(result.session?.user.user_metadata.full_name).toBe('Budi');
    expect(getLocalSession()?.user.email).toBe('budi@example.com');
  });

  it('rejects duplicate sign-up on the same device', () => {
    signUpLocal({ email: 'budi@example.com', password: 'Rahasia123!', name: 'Budi' });
    const duplicate = signUpLocal({ email: 'budi@example.com', password: 'Lain123!', name: 'Budi Lain' });
    expect(duplicate.session).toBeNull();
    expect(duplicate.error).toMatch(/sudah terdaftar/i);
  });

  it('signs in with the right password and rejects the wrong one', () => {
    signUpLocal({ email: 'siti@example.com', password: 'Benar123!', name: 'Siti' });
    signOutLocal();
    expect(getLocalSession()).toBeNull();

    const wrong = signInLocal('siti@example.com', 'Salah123!');
    expect(wrong.session).toBeNull();
    expect(wrong.error).toMatch(/password lokal salah/i);

    const ok = signInLocal('siti@example.com', 'Benar123!');
    expect(ok.error).toBeNull();
    expect(ok.session?.user.email).toBe('siti@example.com');
  });

  it('returns a helpful error when the local account does not exist', () => {
    const result = signInLocal('tidakada@example.com', 'Apa12345!');
    expect(result.session).toBeNull();
    expect(result.error).toMatch(/belum ada di perangkat ini/i);
  });

  it('creates a reusable guest session', () => {
    const first = signInAsGuest();
    const second = signInAsGuest();
    expect(first.user.email).toBe('tamu@omniwealth.local');
    expect(second.user.id).toBe(first.user.id);
    expect(getLocalSession()?.user.id).toBe(first.user.id);
  });
});
