// ============================================================
// OmniWealth – SettingsDashboard.tsx
// Dark, app-consistent settings panel:
//   • Preferences: currency display
//   • Shortcuts: notification channels
//   • Data: export JSON backup, logout, reset all data
//   • About: honest mode & privacy info (local vs cloud)
// ============================================================

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, DollarSign, Download, Trash2,
  Info, ChevronRight, Shield, RefreshCw,
  AlertTriangle, X, Check, LogOut,
} from 'lucide-react';
import { useAppStore, type CurrencySymbol } from '../store/useAppStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { isSupabaseConfigured } from '../lib/supabase';

// ── Reusable section header ───────────────────────────────────
function SectionHeader({ title }: { title: string }) {
  return (
    <div className="px-4 pt-6 pb-1.5">
      <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
        {title}
      </p>
    </div>
  );
}

// ── Reusable settings row ─────────────────────────────────────
interface RowProps {
  icon:      React.ReactNode;
  iconBg:    string;
  label:     string;
  sublabel?: string;
  right?:    React.ReactNode;
  danger?:   boolean;
  onClick?:  () => void;
}

function SettingsRow({ icon, iconBg, label, sublabel, right, danger = false, onClick }: RowProps) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
      className={`
        w-full flex items-center gap-3.5 px-4 py-3.5
        bg-[#0B1224]
        border-b border-white/5 last:border-b-0
        transition-colors duration-150
        ${onClick ? 'active:bg-white/5 cursor-pointer hover:bg-white/[0.03]' : 'cursor-default'}
        ${danger ? 'text-rose-400' : 'text-slate-100'}
      `}
    >
      {/* Icon */}
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
        {icon}
      </div>

      {/* Label */}
      <div className="flex-1 text-left min-w-0">
        <p className={`text-sm font-semibold leading-tight ${danger ? 'text-rose-400' : ''}`}>
          {label}
        </p>
        {sublabel && (
          <p className="text-xs text-slate-400 mt-0.5 truncate">{sublabel}</p>
        )}
      </div>

      {/* Right side */}
      <div className="flex-shrink-0 flex items-center gap-1">
        {right ?? (onClick && !danger && <ChevronRight size={15} className="text-slate-600" />)}
      </div>
    </div>
  );
}

// ── Confirmation dialog ───────────────────────────────────────
function ResetConfirmDialog({
  onConfirm,
  onCancel,
  localMode,
}: {
  onConfirm: () => void;
  onCancel:  () => void;
  localMode: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0B1224] border border-white/10 rounded-3xl overflow-hidden shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="p-6 text-center border-b border-white/5">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 flex items-center justify-center mx-auto mb-3">
            <AlertTriangle size={28} className="text-rose-500" />
          </div>
          <h3 className="text-lg font-black text-white">Reset Semua Data?</h3>
          <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
            {localMode
              ? 'Semua rekening, transaksi, budget, dan investasi di perangkat ini akan dihapus permanen, lalu kamu keluar dari sesi. Tindakan ini tidak bisa dibatalkan.'
              : 'Semua rekening, transaksi, budget, dan investasi akan dihapus permanen dari server, sesi kamu berakhir, dan kamu keluar dari akun. Tindakan ini tidak bisa dibatalkan.'}
          </p>
        </div>

        {/* Actions */}
        <div className="p-4 flex flex-col gap-2.5">
          <button
            onClick={onConfirm}
            className="w-full flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-600 active:scale-[0.98] text-white rounded-2xl py-3.5 font-bold text-sm transition-all"
          >
            <Trash2 size={16} /> Ya, Hapus Semua
          </button>
          <button
            onClick={onCancel}
            className="w-full flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 rounded-2xl py-3.5 font-bold text-sm transition-all"
          >
            <X size={16} /> Batalkan
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────
export function SettingsDashboard() {
  const navigate      = useNavigate();
  const currency      = useAppStore((s) => s.currency);
  const setCurrency   = useAppStore((s) => s.setCurrency);
  const exportData    = useAppStore((s) => s.exportData);
  const resetAllData  = useAppStore((s) => s.resetAllData);
  const logout        = useAppStore((s) => s.logout);
  const email         = useNotificationStore((s) => s.prefs.email);
  const unread        = useNotificationStore((s) => s.items.filter((item) => !item.read).length);

  const [showResetDialog, setShowResetDialog] = useState(false);
  const [exported,        setExported]        = useState(false);
  const [isResetting,     setIsResetting]     = useState(false);
  const [actionError,     setActionError]     = useState<string | null>(null);

  const handleExport = () => {
    exportData();
    setExported(true);
    setTimeout(() => setExported(false), 2500);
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
    setShowResetDialog(false);
    setActionError(null);
    setIsResetting(true);
    const error = await resetAllData();
    // On success the page reloads — we only get here on failure.
    if (error) {
      setIsResetting(false);
      setActionError(error);
    }
  };

  const card = 'mx-3 rounded-2xl overflow-hidden bg-[#0B1224] border border-white/10';

  return (
    <>
      <div className="min-h-screen bg-[#060D1F] text-white pb-10">
        {/* ── Page Title ─────────────────────────────────────── */}
        <div className="px-4 pt-8 pb-4">
          <h1 className="text-2xl font-black">Pengaturan</h1>
          <p className="text-sm text-slate-400 mt-0.5">OmniWealth v1.0.0</p>
        </div>

        {/* PREFERENCES */}
        <SectionHeader title="Preferensi" />
        <div className={card}>
          <SettingsRow
            icon={<Bell size={16} className="text-white" />}
            iconBg="bg-indigo-500"
            label="Notifikasi"
            sublabel={
              unread > 0
                ? `${unread} belum dibaca · atur push & email`
                : email
                  ? `Push browser & email (${email})`
                  : 'Push browser & email'
            }
            onClick={() => navigate('/notifications')}
          />
          <SettingsRow
            icon={<DollarSign size={16} className="text-white" />}
            iconBg="bg-emerald-500"
            label="Simbol Mata Uang"
            sublabel={`Tampilan: ${currency === 'Rp' ? 'Rupiah (Rp)' : 'US Dollar ($)'}`}
            right={
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
                onClick={(e) => e.stopPropagation()}
                aria-label="Simbol mata uang"
                className="text-xs font-bold text-slate-200 bg-slate-800 border border-white/10 rounded-lg px-2 py-1 appearance-none focus:outline-none"
              >
                <option value="Rp">Rp</option>
                <option value="$">$</option>
              </select>
            }
          />
        </div>

        {/* DATA & BACKUP */}
        <SectionHeader title="Data & Backup" />
        <div className={card}>
          <SettingsRow
            icon={exported
              ? <Check size={16} className="text-white" />
              : <Download size={16} className="text-white" />
            }
            iconBg={exported ? 'bg-emerald-500' : 'bg-blue-500'}
            label="Export Data (JSON)"
            sublabel={exported ? 'File berhasil diunduh!' : 'Unduh semua data sebagai file backup'}
            onClick={handleExport}
          />
        </div>

        {/* ACCOUNT */}
        <SectionHeader title="Akun" />
        <div className={card}>
          <SettingsRow
            icon={<LogOut size={16} className="text-white" />}
            iconBg="bg-slate-500"
            label="Keluar dari Akun"
            sublabel="Akhiri sesi di perangkat ini"
            onClick={handleLogout}
          />
        </div>

        {/* DANGER ZONE */}
        <SectionHeader title="Zona Berbahaya" />
        <div className="mx-3 rounded-2xl overflow-hidden bg-[#0B1224] border border-rose-900/40">
          <SettingsRow
            icon={<Trash2 size={16} className="text-white" />}
            iconBg="bg-rose-500"
            label={isResetting ? 'Menghapus data…' : 'Reset Semua Data'}
            sublabel={
              isResetting
                ? 'Mohon tunggu, jangan tutup aplikasi'
                : isSupabaseConfigured
                  ? 'Hapus permanen semua rekening, transaksi, budget & investasi di server'
                  : 'Hapus permanen semua rekening, transaksi, budget & investasi di perangkat ini'
            }
            danger
            onClick={isResetting ? undefined : () => setShowResetDialog(true)}
          />
        </div>

        {/* Error surfaced from logout / reset actions */}
        {actionError && (
          <div className="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-rose-900/50 bg-rose-950/30 px-3.5 py-3">
            <AlertTriangle size={15} className="text-rose-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-rose-400">{actionError}</p>
          </div>
        )}

        {/* ABOUT */}
        <SectionHeader title="Tentang" />
        <div className={card}>
          <SettingsRow
            icon={<Shield size={16} className="text-white" />}
            iconBg="bg-gradient-to-br from-indigo-500 to-purple-600"
            label="OmniWealth"
            sublabel="Versi 1.0.0 · Local-first Wealth Manager"
          />
          <SettingsRow
            icon={<Info size={16} className="text-white" />}
            iconBg={isSupabaseConfigured ? 'bg-emerald-500' : 'bg-slate-500'}
            label={isSupabaseConfigured ? 'Mode Cloud (Supabase)' : 'Mode Lokal (offline)'}
            sublabel={
              isSupabaseConfigured
                ? 'Data tersinkron antar perangkat lewat database Supabase akun ini.'
                : 'Data tersimpan di perangkat ini. Isi Supabase di .env.local untuk sinkron HP ↔ laptop.'
            }
          />
          <SettingsRow
            icon={<RefreshCw size={16} className="text-white" />}
            iconBg="bg-teal-500"
            label="PWA Offline Ready"
            sublabel="App shell tersimpan di cache setelah instalasi pertama"
          />
        </div>

        {/* Footer */}
        <p className="text-[11px] text-center text-slate-600 mt-8 px-4">
          OmniWealth © 2026 · Local-first Wealth Manager PWA
        </p>
      </div>

      {/* Reset confirmation dialog */}
      {showResetDialog && (
        <ResetConfirmDialog
          onConfirm={handleReset}
          onCancel={() => setShowResetDialog(false)}
          localMode={!isSupabaseConfigured}
        />
      )}
    </>
  );
}

export default SettingsDashboard;
