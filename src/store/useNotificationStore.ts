// ============================================================
// OmniWealth – useNotificationStore
// In-app notification center + browser/mobile push + email channel.
// ============================================================

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createId } from '../utils/id';

export type NotificationKind = 'budget' | 'asset' | 'sync' | 'system' | 'security';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export type EmailDeliveryStatus = 'idle' | 'sending' | 'sent' | 'unconfigured' | 'failed';

interface NotificationPrefs {
  pushEnabled: boolean;
  emailEnabled: boolean;
  email: string;
}

interface NotifyInput {
  kind?: NotificationKind;
  title: string;
  body: string;
  /** Skip email for this notification even when the email channel is on. */
  skipEmail?: boolean;
}

interface NotificationState {
  items: AppNotification[];
  prefs: NotificationPrefs;
  emailStatus: EmailDeliveryStatus;
  lastEmailMessage: string | null;

  notify: (input: NotifyInput) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  remove: (id: string) => void;
  clearAll: () => void;
  setPrefs: (patch: Partial<NotificationPrefs>) => void;
  requestPushPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendTestNotification: () => void;
  sendTestEmail: () => Promise<void>;
}

const MAX_ITEMS = 100;

async function showBrowserNotification(title: string, body: string, tag: string): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/icons/pwa-192x192.png',
        });
        return;
      }
    }
    new Notification(title, { body, tag, icon: '/icons/pwa-192x192.png' });
  } catch {
    try {
      new Notification(title, { body, tag });
    } catch {
      /* browser refused to display the notification */
    }
  }
}

async function deliverEmail(
  set: (partial: Partial<NotificationState>) => void,
  to: string,
  subject: string,
  text: string,
): Promise<void> {
  set({ emailStatus: 'sending', lastEmailMessage: null });
  try {
    const response = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text }),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      // Vite dev server (and static hosts) answer /api/* with index.html.
      set({
        emailStatus: 'unconfigured',
        lastEmailMessage: 'Endpoint email (/api/notify) hanya aktif di deployment Vercel dengan RESEND_API_KEY.',
      });
      return;
    }
    const payload = await response.json().catch(() => ({})) as { error?: string; message?: string };
    if (response.ok) {
      set({ emailStatus: 'sent', lastEmailMessage: `Email terkirim ke ${to}.` });
      return;
    }
    if (response.status === 503 || payload.error === 'EMAIL_NOT_CONFIGURED') {
      set({
        emailStatus: 'unconfigured',
        lastEmailMessage: payload.message ?? 'Email belum dikonfigurasi di server (RESEND_API_KEY).',
      });
      return;
    }
    set({
      emailStatus: 'failed',
      lastEmailMessage: payload.message ?? `Gagal mengirim email (HTTP ${response.status}).`,
    });
  } catch (err) {
    set({
      emailStatus: 'failed',
      lastEmailMessage: err instanceof Error ? err.message : 'Gagal menghubungi endpoint email.',
    });
  }
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      items: [],
      prefs: { pushEnabled: false, emailEnabled: false, email: '' },
      emailStatus: 'idle',
      lastEmailMessage: null,

      notify: ({ kind = 'system', title, body, skipEmail = false }) => {
        const item: AppNotification = {
          id: createId(),
          kind,
          title,
          body,
          read: false,
          createdAt: new Date().toISOString(),
        };

        set((state) => ({ items: [item, ...state.items].slice(0, MAX_ITEMS) }));

        const { prefs } = get();
        if (prefs.pushEnabled) {
          void showBrowserNotification(title, body, item.id);
        }
        const recipient = prefs.email.trim();
        if (!skipEmail && prefs.emailEnabled && recipient) {
          void deliverEmail(set, recipient, `[OmniWealth] ${title}`, body);
        }
      },

      markRead: (id) => set((state) => ({
        items: state.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
      })),

      markAllRead: () => set((state) => ({
        items: state.items.map((item) => (item.read ? item : { ...item, read: true })),
      })),

      remove: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),

      clearAll: () => set({ items: [] }),

      setPrefs: (patch) => set((state) => ({ prefs: { ...state.prefs, ...patch } })),

      requestPushPermission: async () => {
        if (typeof Notification === 'undefined') return 'unsupported';
        try {
          const permission = Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
          if (permission === 'granted') {
            set((state) => ({ prefs: { ...state.prefs, pushEnabled: true } }));
          }
          return permission;
        } catch {
          return 'denied';
        }
      },

      sendTestNotification: () => {
        get().notify({
          kind: 'system',
          title: 'Notifikasi tes berhasil',
          body: 'Jika kamu melihat notifikasi browser/HP ini, kanal push sudah aktif.',
        });
      },

      sendTestEmail: async () => {
        const recipient = get().prefs.email.trim();
        if (!recipient) {
          set({ emailStatus: 'failed', lastEmailMessage: 'Isi alamat email tujuan terlebih dahulu.' });
          return;
        }
        await deliverEmail(
          set,
          recipient,
          '[OmniWealth] Tes email notifikasi',
          'Ini email tes dari OmniWealth. Jika kamu menerimanya, kanal email sudah berfungsi.',
        );
      },
    }),
    {
      name: 'omniwealth-notification-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items, prefs: state.prefs }),
    },
  ),
);
