// ============================================================
// OmniWealth – OnboardingWizard
// 4 langkah singkat: selamat datang → pemasukan → rekening → selesai.
// ============================================================

import { useState } from 'react';
import {
  ArrowRight, BarChart3, CheckCircle2, ChevronLeft, Landmark, Lock, Smartphone, Wallet,
} from 'lucide-react';
import { useAppStore, type OnboardingData } from '../store/useAppStore';
import { BANK_OPTIONS } from '../store/useFiatStore';
import { isSupabaseConfigured } from '../lib/supabase';
import { Button, Field, inputClass } from './ui';

function formatIDR(raw: string): string {
  const num = parseInt(raw.replace(/\D/g, ''), 10);
  if (Number.isNaN(num)) return '';
  return num.toLocaleString('id-ID');
}

function Shell({
  step,
  onBack,
  children,
  footer,
}: {
  step: number;
  onBack?: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen justify-center bg-canvas px-5 py-6 text-ink">
      <div className="flex w-full max-w-[420px] flex-col">
        <div className="flex items-center justify-between">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="-ml-1 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[15px] font-medium text-accent hover:bg-accent-soft"
            >
              <ChevronLeft size={18} /> Kembali
            </button>
          ) : <span className="h-8" />}
          <span className="text-[12px] font-medium text-faint tabular">{step + 1} dari 4</span>
        </div>

        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${i <= step ? 'bg-accent' : 'bg-surface-2'}`}
            />
          ))}
        </div>

        <div className="flex flex-1 flex-col py-8">{children}</div>
        <div className="pb-[max(env(safe-area-inset-bottom,0px),8px)]">{footer}</div>
      </div>
    </div>
  );
}

export function OnboardingWizard() {
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [income, setIncome] = useState('');
  const [bank, setBank] = useState('');
  const [balance, setBalance] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const incomeNum = parseInt(income || '0', 10);
  const balanceNum = parseInt(balance || '0', 10);
  const data: OnboardingData = {
    monthlyIncome: Number.isFinite(incomeNum) ? incomeNum : 0,
    bankName: bank.trim() || 'Tunai',
    initialBalance: Number.isFinite(balanceNum) ? balanceNum : 0,
  };

  const handleFinish = async () => {
    setLoading(true);
    setError('');
    try {
      await completeOnboarding(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data awal.');
      setLoading(false);
    }
  };

  // ── Step 0: welcome ────────────────────────────────────────
  if (step === 0) {
    return (
      <Shell
        step={0}
        footer={
          <Button variant="primary" size="lg" className="w-full" onClick={() => setStep(1)}>
            Mulai <ArrowRight size={17} />
          </Button>
        }
      >
        <div className="flex flex-1 flex-col justify-center">
          <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-[20px] bg-accent text-white shadow-[0_12px_36px_rgba(10,132,255,0.3)]">
            <Wallet size={30} strokeWidth={2} />
          </span>
          <h1 className="text-[34px] font-bold leading-[1.1] tracking-[-0.03em]">
            Selamat datang di OmniWealth
          </h1>
          <p className="mt-3 text-[16px] leading-relaxed text-muted">
            Satu tempat untuk mencatat kas, memantau investasi, dan memahami kebiasaan keuanganmu.
          </p>

          <ul className="mt-8 space-y-4">
            {[
              { icon: <BarChart3 size={18} />, title: 'Lacak kekayaan bersih', text: 'Kas, saham, crypto, dan properti dalam satu ringkasan.' },
              { icon: <Smartphone size={18} />, title: 'Harga pasar otomatis', text: 'Saham dan crypto diperbarui dari sumber pasar nyata.' },
              { icon: <Lock size={18} />, title: isSupabaseConfigured ? 'Tersinkron antar perangkat' : 'Tetap jalan offline', text: isSupabaseConfigured ? 'Data disimpan di database Supabase akunmu.' : 'Mode lokal: data tersimpan di perangkat ini.' },
            ].map((item) => (
              <li key={item.title} className="flex items-start gap-3.5">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] bg-surface-2 text-accent">
                  {item.icon}
                </span>
                <div>
                  <p className="text-[15px] font-semibold text-ink">{item.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Shell>
    );
  }

  // ── Step 1: income ─────────────────────────────────────────
  if (step === 1) {
    const presets = [3_000_000, 5_000_000, 8_000_000, 10_000_000, 15_000_000, 20_000_000];
    return (
      <Shell
        step={1}
        onBack={() => setStep(0)}
        footer={
          <Button variant="primary" size="lg" className="w-full" disabled={incomeNum <= 0} onClick={() => setStep(2)}>
            Lanjut <ArrowRight size={17} />
          </Button>
        }
      >
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">Pemasukan bulanan</h1>
        <p className="mt-2 text-[15px] text-muted">Dipakai untuk menghitung rasio tabungan dan proyeksi. Bisa diubah nanti lewat transaksi.</p>

        <div className="mt-8 rounded-[20px] bg-surface p-5 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-[22px] font-semibold text-muted">Rp</span>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              value={formatIDR(income)}
              onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              aria-label="Pemasukan bulanan"
              className="w-full max-w-[260px] bg-transparent text-center text-[34px] font-bold tracking-[-0.03em] text-ink placeholder:text-faint focus:outline-none tabular"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {presets.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setIncome(String(amount))}
              className={`rounded-[12px] py-2.5 text-[13px] font-semibold transition-colors ${
                income === String(amount) ? 'bg-accent text-white' : 'bg-surface-2 text-muted hover:bg-surface-3 hover:text-ink'
              }`}
            >
              {amount / 1_000_000} jt
            </button>
          ))}
        </div>

        <p className="mt-6 text-[12px] leading-relaxed text-faint">
          {isSupabaseConfigured
            ? 'Data disimpan ke database Supabase akunmu.'
            : 'Data disimpan hanya di perangkat ini.'}
        </p>
      </Shell>
    );
  }

  // ── Step 2: bank account ───────────────────────────────────
  if (step === 2) {
    const isValid = bank.trim().length > 0 && /^\d*$/.test(balance);
    return (
      <Shell
        step={2}
        onBack={() => setStep(1)}
        footer={
          <Button variant="primary" size="lg" className="w-full" disabled={!isValid} onClick={() => setStep(3)}>
            Lanjut <ArrowRight size={17} />
          </Button>
        }
      >
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">Rekening utama</h1>
        <p className="mt-2 text-[15px] text-muted">Di mana sebagian besar uangmu disimpan?</p>

        <div className="mt-6 grid grid-cols-4 gap-2">
          {BANK_OPTIONS.slice(0, 8).map((option) => {
            const active = bank === option.name;
            return (
              <button
                key={option.name}
                type="button"
                onClick={() => setBank(option.name)}
                className={`flex flex-col items-center gap-1.5 rounded-[14px] border px-1 py-3 transition-colors ${
                  active ? 'border-accent bg-accent-soft' : 'border-hairline bg-surface hover:bg-[#232325]'
                }`}
              >
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[13px] font-bold text-white"
                  style={{ backgroundColor: option.color }}
                >
                  {option.icon}
                </span>
                <span className="w-full truncate text-center text-[11px] font-medium text-muted">{option.name}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 space-y-4">
          <Field label="Atau tulis nama bank / e-wallet">
            <div className="relative">
              <Landmark size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={BANK_OPTIONS.slice(0, 8).some((b) => b.name === bank) ? '' : bank}
                onChange={(e) => setBank(e.target.value)}
                placeholder="Contoh: Bank Jago"
                className={inputClass + ' pl-10'}
              />
            </div>
          </Field>

          <Field label="Saldo saat ini (IDR)">
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-faint">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={formatIDR(balance)}
                onChange={(e) => setBalance(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className={inputClass + ' pl-10 tabular'}
              />
            </div>
          </Field>
        </div>
      </Shell>
    );
  }

  // ── Step 3: finish ─────────────────────────────────────────
  return (
    <Shell
      step={3}
      onBack={() => setStep(2)}
      footer={
        <Button variant="primary" size="lg" className="w-full" disabled={loading} onClick={() => void handleFinish()}>
          {loading ? 'Menyimpan…' : 'Mulai jelajahi OmniWealth'} <ArrowRight size={17} />
        </Button>
      }
    >
      <div className="flex flex-1 flex-col justify-center">
        <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-[20px] bg-positive/15 text-positive">
          <CheckCircle2 size={32} strokeWidth={2} />
        </span>
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">Siap digunakan</h1>
        <p className="mt-2 text-[15px] text-muted">Periksa ringkasan di bawah, lalu mulai kelola keuanganmu.</p>

        <div className="mt-7 overflow-hidden rounded-[18px] bg-surface">
          {[
            ['Pemasukan bulanan', `Rp ${data.monthlyIncome.toLocaleString('id-ID')}`],
            ['Rekening', data.bankName],
            ['Saldo awal', `Rp ${data.initialBalance.toLocaleString('id-ID')}`],
          ].map(([label, value], index) => (
            <div
              key={label}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 ${index > 0 ? 'border-t border-hairline' : ''}`}
            >
              <span className="text-[14px] text-muted">{label}</span>
              <span className="text-[15px] font-semibold text-ink tabular">{value}</span>
            </div>
          ))}
        </div>

        {error && <p role="alert" className="mt-4 text-[13px] font-medium text-negative">{error}</p>}
      </div>
    </Shell>
  );
}
