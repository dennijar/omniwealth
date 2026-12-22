// ============================================================
// OmniWealth – AddBankModal
// Form tambah rekening bank / e-wallet / kas.
// ============================================================

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useFiatStore, BANK_OPTIONS } from '../store/useFiatStore';
import { useAppStore } from '../store/useAppStore';
import type { Currency } from '../types/fiat';
import { Button, Field, Sheet, inputClass } from './ui';

interface AddBankModalProps {
  onClose: () => void;
}

const CURRENCIES: Currency[] = ['IDR', 'USD', 'EUR', 'SGD', 'MYR'];

export const AddBankModal: React.FC<AddBankModalProps> = ({ onClose }) => {
  const addBankAccount = useFiatStore((s) => s.addBankAccount);
  const setModalOpen = useAppStore((s) => s.setModalOpen);

  React.useEffect(() => {
    setModalOpen(true);
    return () => setModalOpen(false);
  }, [setModalOpen]);

  const [selectedBank, setSelectedBank] = useState(BANK_OPTIONS[0]);
  const [customName, setCustomName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [currency, setCurrency] = useState<Currency>('IDR');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const isOther = selectedBank.name === 'Other';
  const bankName = isOther ? customName.trim() : selectedBank.name;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!bankName) {
      setError('Tulis nama bank atau e-wallet.');
      return;
    }
    const balance = parseFloat(initialBalance.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(balance) || balance < 0) {
      setError('Saldo awal harus berupa angka 0 atau lebih.');
      return;
    }

    setLoading(true);
    const account = await addBankAccount({
      bank_name: bankName,
      account_number: accountNumber.trim() || undefined,
      initial_balance: balance,
      currency,
      color: selectedBank.color,
      icon: isOther ? bankName.charAt(0).toUpperCase() : selectedBank.icon,
    });
    setLoading(false);

    if (!account) {
      setError('Gagal menyimpan rekening. Periksa kembali data kamu.');
      return;
    }
    setSuccess(true);
    setTimeout(() => onClose(), 800);
  };

  return (
    <Sheet
      title="Tambah rekening"
      subtitle="Bank, e-wallet, atau kas tunai"
      onClose={onClose}
      footer={
        <Button type="submit" form="bank-form" variant="primary" size="lg" className="w-full" disabled={loading || success}>
          {success ? 'Rekening ditambahkan' : loading ? 'Menyimpan…' : 'Simpan rekening'}
        </Button>
      }
    >
      <form id="bank-form" onSubmit={handleSubmit} className="space-y-5 pb-2">
        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">Pilih bank</p>
          <div className="grid grid-cols-5 gap-2">
            {BANK_OPTIONS.map((bank) => {
              const active = selectedBank.name === bank.name;
              return (
                <button
                  key={bank.name}
                  type="button"
                  onClick={() => setSelectedBank(bank)}
                  className={`flex flex-col items-center gap-1.5 rounded-[14px] border px-1 py-2.5 transition-colors ${
                    active ? 'border-accent bg-accent-soft' : 'border-hairline bg-surface-2 hover:bg-surface-3'
                  }`}
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[13px] font-bold text-white"
                    style={{ backgroundColor: bank.color }}
                  >
                    {bank.icon}
                  </span>
                  <span className="w-full truncate text-center text-[11px] font-medium text-muted">{bank.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isOther && (
          <Field label="Nama bank / e-wallet">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Contoh: Bank Jago"
              className={inputClass}
            />
          </Field>
        )}

        <Field label="Nomor rekening" hint="opsional">
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="•••• •••• ••••"
            className={inputClass + ' font-mono'}
          />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Field label="Saldo saat ini">
              <input
                type="number"
                inputMode="decimal"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                required
                min="0"
                step="any"
                placeholder="0"
                className={inputClass + ' tabular'}
              />
            </Field>
          </div>
          <Field label="Mata uang">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className={inputClass + ' appearance-none'}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-[14px] bg-negative/12 px-3.5 py-3 text-[13px] font-medium text-negative">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="flex items-start gap-2.5 rounded-[14px] bg-positive/12 px-3.5 py-3 text-[13px] font-medium text-positive">
            <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" />
            <span>Rekening berhasil ditambahkan.</span>
          </div>
        )}
      </form>
    </Sheet>
  );
};
