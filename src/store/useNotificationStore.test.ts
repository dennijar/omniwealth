import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useNotificationStore', () => {
  it('adds, marks read and removes notifications', async () => {
    const { useNotificationStore } = await import('./useNotificationStore');
    useNotificationStore.setState({ items: [], prefs: { pushEnabled: false, emailEnabled: false, email: '' } });

    useNotificationStore.getState().notify({ kind: 'budget', title: 'Anggaran habis', body: 'Detail', skipEmail: true });
    useNotificationStore.getState().notify({ kind: 'system', title: 'Kedua', body: 'Detail 2', skipEmail: true });

    let state = useNotificationStore.getState();
    expect(state.items).toHaveLength(2);
    expect(state.items[0].title).toBe('Kedua');
    expect(state.items[0].read).toBe(false);

    state.markAllRead();
    state = useNotificationStore.getState();
    expect(state.items.every((item) => item.read)).toBe(true);

    const id = state.items[0].id;
    state.remove(id);
    expect(useNotificationStore.getState().items).toHaveLength(1);

    state.clearAll();
    expect(useNotificationStore.getState().items).toHaveLength(0);
  });

  it('reports EMAIL_NOT_CONFIGURED when /api/notify answers 503', async () => {
    const { useNotificationStore } = await import('./useNotificationStore');
    useNotificationStore.setState({
      items: [],
      prefs: { pushEnabled: false, emailEnabled: true, email: 'tes@example.com' },
      emailStatus: 'idle',
      lastEmailMessage: null,
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ error: 'EMAIL_NOT_CONFIGURED', message: 'Belum dikonfigurasi.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    )));

    await useNotificationStore.getState().sendTestEmail();
    const state = useNotificationStore.getState();
    expect(state.emailStatus).toBe('unconfigured');
    expect(state.lastEmailMessage).toBe('Belum dikonfigurasi.');
  });

  it('marks email as sent when /api/notify succeeds', async () => {
    const { useNotificationStore } = await import('./useNotificationStore');
    useNotificationStore.setState({
      items: [],
      prefs: { pushEnabled: false, emailEnabled: true, email: 'tes@example.com' },
      emailStatus: 'idle',
      lastEmailMessage: null,
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ ok: true, id: 'email_123' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));

    await useNotificationStore.getState().sendTestEmail();
    const state = useNotificationStore.getState();
    expect(state.emailStatus).toBe('sent');
    expect(state.lastEmailMessage).toContain('tes@example.com');
  });
});
