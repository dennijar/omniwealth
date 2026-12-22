import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Info,
  Mail,
  RefreshCw,
  Send,
  Shield,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  useNotificationStore,
  type NotificationKind,
} from '../store/useNotificationStore';
import { isSupabaseConfigured } from '../lib/supabase';

const KIND_META: Record<NotificationKind, { label: string; icon: React.ReactNode; cls: string }> = {
  budget: {
    label: 'Anggaran',
    icon: <Wallet size={16} />,
    cls: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  asset: {
    label: 'Investasi',
    icon: <TrendingUp size={16} />,
    cls: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  },
  sync: {
    label: 'Sinkronisasi',
    icon: <RefreshCw size={16} />,
    cls: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  security: {
    label: 'Keamanan',
    icon: <Shield size={16} />,
    cls: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  },
  system: {
    label: 'Sistem',
    icon: <Info size={16} />,
    cls: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
  },
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Toggle({ enabled, onToggle, label }: { enabled: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={label}
      onClick={onToggle}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
        enabled ? 'bg-indigo-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
          enabled ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function NotificationsPage() {
  const items = useNotificationStore((s) => s.items);
  const prefs = useNotificationStore((s) => s.prefs);
  const emailStatus = useNotificationStore((s) => s.emailStatus);
  const lastEmailMessage = useNotificationStore((s) => s.lastEmailMessage);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const remove = useNotificationStore((s) => s.remove);
  const clearAll = useNotificationStore((s) => s.clearAll);
  const setPrefs = useNotificationStore((s) => s.setPrefs);
  const requestPushPermission = useNotificationStore((s) => s.requestPushPermission);
  const sendTestNotification = useNotificationStore((s) => s.sendTestNotification);
  const sendTestEmail = useNotificationStore((s) => s.sendTestEmail);

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [enableEmailTest, setEnableEmailTest] = useState(false);

  useEffect(() => {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
    } else {
      setPermission(Notification.permission);
    }
  }, []);

  const unread = items.filter((item) => !item.read).length;
  const emailBusy = emailStatus === 'sending';

  const handleEnablePush = async () => {
    const result = await requestPushPermission();
    setPermission(result);
    if (result === 'granted') {
      sendTestNotification();
    }
  };

  return (
    <div className="min-h-screen bg-[#060D1F] text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <BellRing size={20} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Notifikasi</h1>
              <p className="text-xs sm:text-sm text-slate-400">
                {unread > 0 ? `${unread} belum dibaca · ${items.length} total` : `${items.length} notifikasi · semua sudah dibaca`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={sendTestNotification}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold transition-colors"
            >
              <Send size={14} /> Kirim tes
            </button>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 disabled:opacity-40 transition-colors"
            >
              <CheckCheck size={14} /> Tandai semua dibaca
            </button>
          </div>
        </header>

        {/* Channel preferences */}
        <section className="grid gap-4 md:grid-cols-2">
          {/* Browser / mobile push */}
          <div className="rounded-2xl border border-white/10 bg-[#0B1224] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center flex-shrink-0">
                <Smartphone size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-bold">Push browser / HP</h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Tampil sebagai notifikasi sistem saat aplikasi terbuka atau terpasang sebagai PWA.
                  Untuk HP, buka lewat HTTPS lalu &quot;Add to Home Screen&quot;.
                </p>
              </div>
              <Toggle
                enabled={prefs.pushEnabled}
                onToggle={() => setPrefs({ pushEnabled: !prefs.pushEnabled })}
                label="Aktifkan push browser"
              />
            </div>

            {permission === 'unsupported' ? (
              <p className="text-xs text-amber-400">Browser ini tidak mendukung Notification API.</p>
            ) : permission === 'granted' ? (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <Check size={14} /> Izin notifikasi browser sudah diberikan.
              </p>
            ) : permission === 'denied' ? (
              <p className="text-xs text-rose-400">
                Izin notifikasi diblokir. Ubah di pengaturan situs browser (Site settings → Notifications).
              </p>
            ) : (
              <button
                type="button"
                onClick={handleEnablePush}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-xs font-bold transition-colors"
              >
                <Bell size={14} /> Izinkan notifikasi browser
              </button>
            )}
          </div>

          {/* Email */}
          <div className="rounded-2xl border border-white/10 bg-[#0B1224] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center flex-shrink-0">
                <Mail size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-bold">Notifikasi email</h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Kirim ringkasan Alert ke email saat anggaran terlampaui atau ada event penting.
                </p>
              </div>
              <Toggle
                enabled={prefs.emailEnabled}
                onToggle={() => setPrefs({ emailEnabled: !prefs.emailEnabled })}
                label="Aktifkan notifikasi email"
              />
            </div>

            <input
              type="email"
              value={prefs.email}
              onChange={(e) => setPrefs({ email: e.target.value })}
              placeholder="nama@email.com"
              className="w-full bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void sendTestEmail()}
                disabled={emailBusy || !prefs.email.trim()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-xs font-bold disabled:opacity-40 transition-colors"
              >
                <Mail size={14} /> {emailBusy ? 'Mengirim…' : 'Kirim email tes'}
              </button>
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-400 px-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={enableEmailTest}
                  onChange={(e) => setEnableEmailTest(e.target.checked)}
                  className="accent-emerald-500"
                />
                info konfigurasi
              </label>
            </div>

            {lastEmailMessage && (
              <p
                className={`text-xs leading-relaxed ${
                  emailStatus === 'sent'
                    ? 'text-emerald-400'
                    : emailStatus === 'unconfigured'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {lastEmailMessage}
              </p>
            )}

            {enableEmailTest && (
              <p className="text-[11px] text-slate-400 leading-relaxed bg-white/5 rounded-xl p-3">
                Email dikirim lewat endpoint serverless <code className="text-slate-200">/api/notify</code>{' '}
                (Vercel) memakai Resend. Set <code className="text-slate-200">RESEND_API_KEY</code> dan{' '}
                <code className="text-slate-200">NOTIFY_FROM_EMAIL</code> di Environment Variables.
                Tanpa itu, notifikasi tetap tersimpan di aplikasi.
              </p>
            )}
          </div>
        </section>

        {/* List */}
        <section className="rounded-2xl border border-white/10 bg-[#0B1224] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
            <h2 className="text-sm font-bold">Riwayat notifikasi</h2>
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 size={13} /> Bersihkan semua
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/5 flex items-center justify-center text-slate-500 mb-3">
                <Bell size={20} />
              </div>
              <p className="text-sm font-semibold text-slate-300">Belum ada notifikasi</p>
              <p className="text-xs text-slate-500 mt-1">
                Klik &quot;Kirim tes&quot; atau catat transaksi yang melewati anggaran untuk melihat notifikasi di sini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/5">
              {items.map((item) => {
                const meta = KIND_META[item.kind];
                return (
                  <li
                    key={item.id}
                    className={`flex items-start gap-3 px-4 sm:px-5 py-4 transition-colors ${
                      item.read ? 'bg-transparent' : 'bg-indigo-500/[0.04]'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${meta.cls}`}>
                      {meta.icon}
                    </div>
                    <button
                      type="button"
                      onClick={() => markRead(item.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-100">{item.title}</span>
                        {!item.read && (
                          <span className="text-[9px] font-black uppercase tracking-widest text-indigo-400">
                            Baru
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{item.body}</p>
                      <p className="text-[10px] text-slate-500 mt-1.5 font-mono">
                        {meta.label} · {formatWhen(item.createdAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      aria-label="Hapus notifikasi"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors flex-shrink-0"
                    >
                      <X size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Info banner */}
        <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3.5 text-xs text-slate-400 leading-relaxed">
          <AlertTriangle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
          <p>
            {isSupabaseConfigured
              ? 'Mode cloud aktif: data & notifikasi tersinkron lewat Supabase. Push latar belakang di HP memerlukan HTTPS + PWA; email memerlukan RESEND_API_KEY di server.'
              : 'Mode lokal aktif: notifikasi tersimpan di perangkat ini saja. Untuk sinkron HP ↔ laptop dan email, hubungkan Supabase lalu deploy (lihat README).'}
          </p>
        </div>
      </div>
    </div>
  );
}

export default NotificationsPage;
