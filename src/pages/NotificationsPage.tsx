import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell, BellRing, Check, CheckCheck, Info, Mail, RefreshCw, Send, Shield,
  Smartphone, Trash2, TrendingUp, Wallet, X,
} from 'lucide-react';
import {
  useNotificationStore,
  type NotificationKind,
} from '../store/useNotificationStore';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  Button, Card, EmptyState, PageHeader, SegmentedControl, Switch, inputClass,
} from '../components/ui';

const KIND_META: Record<NotificationKind, { label: string; icon: React.ReactNode; cls: string }> = {
  budget: { label: 'Anggaran', icon: <Wallet size={16} />, cls: 'bg-warning/12 text-warning' },
  asset: { label: 'Investasi', icon: <TrendingUp size={16} />, cls: 'bg-[#5E5CE6]/15 text-[#A5A3FF]' },
  sync: { label: 'Sinkronisasi', icon: <RefreshCw size={16} />, cls: 'bg-accent-soft text-accent' },
  security: { label: 'Keamanan', icon: <Shield size={16} />, cls: 'bg-negative/12 text-negative' },
  system: { label: 'Sistem', icon: <Info size={16} />, cls: 'bg-surface-3 text-muted' },
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(d);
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
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (typeof Notification === 'undefined') setPermission('unsupported');
    else setPermission(Notification.permission);
  }, []);

  const unread = items.filter((item) => !item.read).length;
  const visible = useMemo(
    () => (filter === 'unread' ? items.filter((item) => !item.read) : items),
    [items, filter],
  );
  const emailBusy = emailStatus === 'sending';

  const handleEnablePush = async () => {
    const result = await requestPushPermission();
    setPermission(result);
    if (result === 'granted') sendTestNotification();
  };

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Notifikasi"
        subtitle={unread > 0 ? `${unread} belum dibaca · ${items.length} total` : `${items.length} notifikasi · semua sudah dibaca`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={markAllRead} disabled={unread === 0}>
              <CheckCheck size={14} /> <span className="hidden sm:inline">Tandai dibaca</span>
            </Button>
            <Button variant="primary" size="sm" onClick={sendTestNotification}>
              <Send size={14} /> Kirim tes
            </Button>
          </>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 lg:px-8">
        {/* Channels */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Push */}
          <Card className="p-5">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[13px] bg-accent-soft text-accent">
                <Smartphone size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[16px] font-semibold text-ink">Push browser &amp; HP</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Notifikasi sistem saat aplikasi terbuka atau terpasang sebagai PWA. Di HP, buka lewat HTTPS lalu tambahkan ke Home Screen.
                </p>
              </div>
              <Switch
                checked={prefs.pushEnabled}
                onChange={(next) => setPrefs({ pushEnabled: next })}
                label="Aktifkan push browser"
              />
            </div>

            <div className="mt-4">
              {permission === 'unsupported' ? (
                <p className="text-[13px] text-warning">Browser ini tidak mendukung Notification API.</p>
              ) : permission === 'granted' ? (
                <p className="flex items-center gap-1.5 text-[13px] text-positive">
                  <Check size={14} /> Izin notifikasi browser sudah diberikan.
                </p>
              ) : permission === 'denied' ? (
                <p className="text-[13px] leading-relaxed text-negative">
                  Izin diblokir. Buka pengaturan situs di browser → Notifications → izinkan.
                </p>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => void handleEnablePush()}>
                  <Bell size={14} /> Izinkan notifikasi browser
                </Button>
              )}
            </div>
          </Card>

          {/* Email */}
          <Card className="p-5">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[13px] bg-positive/12 text-positive">
                <Mail size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[16px] font-semibold text-ink">Notifikasi email</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Kirim peringatan ke email saat anggaran hampir habis atau terlampaui.
                </p>
              </div>
              <Switch
                checked={prefs.emailEnabled}
                onChange={(next) => setPrefs({ emailEnabled: next })}
                label="Aktifkan notifikasi email"
              />
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="email"
                value={prefs.email}
                onChange={(e) => setPrefs({ email: e.target.value })}
                placeholder="nama@email.com"
                aria-label="Alamat email tujuan"
                className={inputClass + ' flex-1'}
              />
              <Button
                variant="secondary"
                onClick={() => void sendTestEmail()}
                disabled={emailBusy || !prefs.email.trim()}
              >
                {emailBusy ? 'Mengirim…' : 'Kirim tes'}
              </Button>
            </div>

            {lastEmailMessage && (
              <p className={`mt-3 text-[13px] leading-relaxed ${
                emailStatus === 'sent' ? 'text-positive' : emailStatus === 'unconfigured' ? 'text-warning' : 'text-negative'
              }`}>
                {lastEmailMessage}
              </p>
            )}

            <p className="mt-3 text-[12px] leading-relaxed text-faint">
              Dikirim lewat <code className="font-mono text-muted">/api/notify</code> (Resend). Server membutuhkan <code className="font-mono text-muted">RESEND_API_KEY</code> dan <code className="font-mono text-muted">NOTIFY_FROM_EMAIL</code>.
            </p>
          </Card>
        </div>

        {/* History */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
            <h2 className="text-[17px] font-semibold text-ink">Riwayat</h2>
            <div className="flex items-center gap-2">
              <SegmentedControl
                options={[{ value: 'all', label: 'Semua' }, { value: 'unread', label: `Belum dibaca${unread ? ` (${unread})` : ''}` }]}
                value={filter}
                onChange={setFilter}
                size="sm"
              />
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-negative"
                >
                  <Trash2 size={13} /> Bersihkan
                </button>
              )}
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<Bell size={20} />}
              title={filter === 'unread' && items.length > 0 ? 'Semua sudah dibaca' : 'Belum ada notifikasi'}
              message={filter === 'unread' && items.length > 0
                ? 'Tidak ada notifikasi yang belum dibaca.'
                : 'Klik "Kirim tes" atau catat pengeluaran yang mendekati batas anggaran.'}
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {visible.map((item) => {
                const meta = KIND_META[item.kind];
                return (
                  <li key={item.id} className={`flex items-start gap-3 px-4 py-4 sm:px-5 ${item.read ? '' : 'bg-accent/[0.045]'}`}>
                    <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] ${meta.cls}`}>
                      {meta.icon}
                    </span>
                    <button
                      type="button"
                      onClick={() => markRead(item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-[15px] font-semibold text-ink">{item.title}</span>
                        {!item.read && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-accent" aria-label="Belum dibaca" />}
                      </span>
                      <span className="mt-1 block text-[13px] leading-relaxed text-muted">{item.body}</span>
                      <span className="mt-1.5 block text-[12px] text-faint">{meta.label} · {formatWhen(item.createdAt)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      aria-label="Hapus notifikasi"
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:bg-surface-2 hover:text-negative"
                    >
                      <X size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="flex items-start gap-2.5 px-1 text-[12px] leading-relaxed text-faint">
          {isSupabaseConfigured ? <BellRing size={14} className="mt-0.5 flex-shrink-0" /> : <Info size={14} className="mt-0.5 flex-shrink-0" />}
          <p>
            {isSupabaseConfigured
              ? 'Mode cloud aktif: data tersinkron lewat Supabase. Push latar belakang di HP memerlukan HTTPS + PWA; email memerlukan RESEND_API_KEY di server.'
              : 'Mode lokal aktif: notifikasi tersimpan di perangkat ini saja. Hubungkan Supabase lalu deploy untuk sinkron HP ↔ laptop dan email.'}
          </p>
        </div>
      </div>
    </div>
  );
}

export default NotificationsPage;
