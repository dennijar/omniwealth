import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, ChevronRight, Cloud, DollarSign, Download, HardDrive, Info, LogOut,
  RefreshCw, Shield, Smartphone, Trash2,
} from 'lucide-react';
import { Button, Card, PageHeader, SectionLabel, Sheet } from './ui';
import { useAppStore, type CurrencySymbol } from '../store/useAppStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { isSupabaseConfigured } from '../lib/supabase';

function Row({
  icon,
  label,
  sublabel,
  right,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  right?: React.ReactNode;
  danger?: boolean;
  onClick?: () => void;
}) {
  const interactive = Boolean(onClick);
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); } } : undefined}
      className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors ${
        interactive ? 'cursor-pointer hover:bg-white/[0.035] active:bg-white/[0.06]' : ''
      }`}
    >
      <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[9px] text-white ${danger ? 'bg-negative' : 'bg-accent'}`}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[15px] font-medium leading-tight ${danger ? 'text-negative' : 'text-ink'}`}>{label}</p>
        {sublabel && <p className="mt-0.5 truncate text-[13px] text-muted">{sublabel}</p>}
      </div>
      {right ?? (interactive && !danger ? <ChevronRight size={16} className="flex-shrink-0 text-faint" /> : null)}
    </div>
  );
}

export function SettingsDashboard() {
  const navigate = useNavigate();
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const exportData = useAppStore((s) => s.exportData);
  const resetAllData = useAppStore((s) => s.resetAllData);
  const logout = useAppStore((s) => s.logout);

  const email = useNotificationStore((s) => s.prefs.email);
  const unread = useNotificationStore((s) => s.items.filter((item) => !item.read).length);

  const [showReset, setShowReset] = useState(false);
  const [exported, setExported] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleExport = () => {
    exportData();
    setExported(true);
    setTimeout(() => setExported(false), 2200);
  };

  const handleLogout = async () => {
    setActionError(null);
    try {
      await logout();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal keluar dari akun.');
    }
  };

  const handleReset = async () => {
    setShowReset(false);
    setActionError(null);
    setIsResetting(true);
    const error = await resetAllData();
    if (error) {
      setIsResetting(false);
      setActionError(error);
    }
  };

  return (
    <div className="mx-auto max-w-[820px] pb-10">
      <PageHeader title="Pengaturan" subtitle="Preferensi, data, dan akun" />

      <div className="space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Preferences */}
        <section className="space-y-2">
          <SectionLabel>Preferensi</SectionLabel>
          <Card className="overflow-hidden divide-y divide-hairline">
            <Row
              icon={<Bell size={16} />}
              label="Notifikasi"
              sublabel={unread > 0 ? `${unread} belum dibaca · atur push & email` : email ? `Push browser & email (${email})` : 'Push browser & email'}
              onClick={() => navigate('/notifications')}
            />
            <Row
              icon={<DollarSign size={16} />}
              label="Mata uang tampilan"
              sublabel={currency === 'Rp' ? 'Rupiah (Rp) — nilai asli transaksi' : 'Dolar AS ($) — dikonversi dengan kurs acuan'}
              right={
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
                  aria-label="Mata uang tampilan"
                  className="rounded-[10px] border border-hairline bg-surface-2 px-3 py-1.5 text-[13px] font-semibold text-ink focus:outline-none"
                >
                  <option value="Rp">Rp</option>
                  <option value="$">$</option>
                </select>
              }
            />
          </Card>
        </section>

        {/* Data */}
        <section className="space-y-2">
          <SectionLabel>Data & backup</SectionLabel>
          <Card className="overflow-hidden divide-y divide-hairline">
            <Row
              icon={<Download size={16} />}
              label={exported ? 'File backup diunduh' : 'Ekspor data (JSON)'}
              sublabel="Unduh seluruh rekening, transaksi, anggaran, dan aset"
              onClick={handleExport}
            />
          </Card>
        </section>

        {/* Account */}
        <section className="space-y-2">
          <SectionLabel>Akun</SectionLabel>
          <Card className="overflow-hidden divide-y divide-hairline">
            <Row
              icon={<LogOut size={16} />}
              label="Keluar dari akun"
              sublabel="Akhiri sesi di perangkat ini"
              onClick={() => void handleLogout()}
            />
          </Card>
        </section>

        {/* Danger zone */}
        <section className="space-y-2">
          <SectionLabel>Zona berbahaya</SectionLabel>
          <Card className="overflow-hidden">
            <Row
              icon={<Trash2 size={16} />}
              label={isResetting ? 'Menghapus data…' : 'Reset semua data'}
              sublabel={isSupabaseConfigured
                ? 'Hapus permanen seluruh data akun di server lalu keluar'
                : 'Hapus permanen seluruh data di perangkat ini lalu keluar'}
              danger
              onClick={isResetting ? undefined : () => setShowReset(true)}
            />
          </Card>
          {actionError && (
            <p role="alert" className="px-1 text-[13px] font-medium text-negative">{actionError}</p>
          )}
        </section>

        {/* About */}
        <section className="space-y-2">
          <SectionLabel>Tentang</SectionLabel>
          <Card className="overflow-hidden divide-y divide-hairline">
            <Row
              icon={<Shield size={16} />}
              label="OmniWealth"
              sublabel="Versi 1.0.0"
            />
            <Row
              icon={isSupabaseConfigured ? <Cloud size={16} /> : <HardDrive size={16} />}
              label={isSupabaseConfigured ? 'Mode cloud (Supabase)' : 'Mode lokal (offline)'}
              sublabel={isSupabaseConfigured
                ? 'Data tersinkron antar perangkat lewat akun Supabase yang sama.'
                : 'Data tersimpan di perangkat ini. Isi Supabase di .env.local untuk sinkron HP ↔ laptop.'}
            />
            <Row
              icon={<RefreshCw size={16} />}
              label="Siap dipakai offline (PWA)"
              sublabel="Tampilan aplikasi tersimpan di cache setelah instalasi pertama."
            />
            <Row
              icon={<Smartphone size={16} />}
              label="Pasang di HP"
              sublabel="Buka menu browser → Add to Home Screen / Install app."
            />
            <Row
              icon={<Info size={16} />}
              label="Catatan"
              sublabel="Skor dan wawasan bersifat edukatif, bukan nasihat keuangan resmi."
            />
          </Card>
        </section>

        <p className="pt-2 text-center text-[12px] text-faint">OmniWealth © 2026</p>
      </div>

      {showReset && (
        <Sheet
          title="Reset semua data?"
          onClose={() => !isResetting && setShowReset(false)}
          size="sm"
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="destructive" size="lg" className="w-full" disabled={isResetting} onClick={() => void handleReset()}>
                {isResetting ? 'Menghapus…' : 'Ya, hapus semua'}
              </Button>
              <Button variant="secondary" size="lg" className="w-full" disabled={isResetting} onClick={() => setShowReset(false)}>
                Batal
              </Button>
            </div>
          }
        >
          <p className="pb-2 text-[14px] leading-relaxed text-muted">
            {isSupabaseConfigured
              ? 'Semua rekening, transaksi, anggaran, dan investasi akan dihapus permanen dari server, lalu kamu keluar dari akun. Tindakan ini tidak bisa dibatalkan.'
              : 'Semua rekening, transaksi, anggaran, dan investasi di perangkat ini akan dihapus permanen, lalu kamu keluar dari sesi. Tindakan ini tidak bisa dibatalkan.'}
          </p>
        </Sheet>
      )}
    </div>
  );
}

export default SettingsDashboard;
