// ============================================================
// OmniWealth – TransactionModal
// Catat pemasukan / pengeluaran / transfer dengan validasi jelas.
// ============================================================

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useFiatStore, TRANSACTION_CATEGORIES } from '../store/useFiatStore';
import type { TransactionType } from '../types/fiat';
import { format } from 'date-fns';
import { Button, Field, SegmentedControl, Sheet, inputClass } from './ui';

interface TransactionModalProps {
  onClose: () => void;
  defaultType?: TransactionType;
}

const TYPE_OPTIONS: ReadonlyArray<{ value: TransactionType; label: string }> = [
  { value: 'EXPENSE', label: 'Pengeluaran' },
  { value: 'INCOME', label: 'Pemasukan' },
  { value: 'TRANSFER', label: 'Transfer' },
];

const TYPE_LABEL: Record<TransactionType, string> = {
  INCOME: 'Pemasukan',
  EXPENSE: 'Pengeluaran',
  TRANSFER: 'Transfer',
};

export const TransactionModal: React.FC<TransactionModalProps> = ({ onClose, defaultType = 'EXPENSE' }) => {
  const bankAccounts = useFiatStore((s) => s.bankAccounts);
  const addTransaction = useFiatStore((s) => s.addTransaction);
  const setModalOpen = useAppStore((s) => s.setModalOpen);

  React.useEffect(() => {
    setModalOpen(true);
    return () => setModalOpen(false);
  }, [setModalOpen]);

  const [type, setType] = useState<TransactionType>(defaultType);
  const [bankId, setBankId] = useState(bankAccounts[0]?.id ?? '');
  const [toBankId, setToBankId] = useState('');
  const [category, setCategory] = useState(TRANSACTION_CATEGORIES[defaultType][0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [description, setDescription] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const hasAccounts = bankAccounts.length > 0;
  const otherAccounts = bankAccounts.filter((a) => a.id !== bankId);

  const handleTypeChange = (t: TransactionType) => {
    setType(t);
    setCategory(TRANSACTION_CATEGORIES[t][0]);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankId || !amount || !category) {
      setFeedback({ type: 'error', message: 'Lengkapi rekening, kategori, dan nominal terlebih dahulu.' });
      return;
    }
    const parsedAmount = parseFloat(amount.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ type: 'error', message: 'Nominal harus lebih dari 0.' });
      return;
    }
    if (type === 'TRANSFER' && !toBankId) {
      setFeedback({ type: 'error', message: 'Pilih rekening tujuan transfer.' });
      return;
    }
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      setFeedback({ type: 'error', message: 'Tanggal tidak valid.' });
      return;
    }

    setLoading(true);
    setFeedback(null);
    const result = await addTransaction({
      bank_account_id: bankId,
      type,
      category,
      amount: parsedAmount,
      date: parsedDate.toISOString(),
      description: description.trim() || undefined,
      transfer_to_account_id: type === 'TRANSFER' ? toBankId : undefined,
    });
    setLoading(false);

    if (result.success) {
      setFeedback({ type: 'success', message: 'Transaksi berhasil dicatat.' });
      setTimeout(() => onClose(), 800);
    } else {
      setFeedback({ type: 'error', message: result.warning ?? 'Gagal mencatat transaksi.' });
    }
  };

  return (
    <Sheet
      title="Catat transaksi"
      subtitle={hasAccounts ? 'Saldo rekening diperbarui otomatis' : 'Tambahkan rekening terlebih dahulu'}
      onClose={onClose}
      footer={
        <Button
          type="submit"
          form="tx-form"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={loading || !bankId || !amount}
        >
          {loading ? 'Menyimpan…' : `Simpan ${TYPE_LABEL[type].toLowerCase()}`}
        </Button>
      }
    >
      {!hasAccounts ? (
        <div className="rounded-[16px] bg-surface-2 p-4 text-[14px] text-muted">
          Belum ada rekening. Tutup panel ini lalu tambahkan rekening bank atau e-wallet lebih dulu.
        </div>
      ) : (
        <form id="tx-form" onSubmit={handleSubmit} className="space-y-4 pb-2">
          <SegmentedControl
            options={TYPE_OPTIONS}
            value={type}
            onChange={handleTypeChange}
            className="w-full [&>button]:flex-1"
          />

          <div className="rounded-[18px] bg-surface-2 px-4 py-4 text-center">
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-faint">Nominal (IDR)</p>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="text-[22px] font-semibold text-muted">Rp</span>
              <input
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                min="1"
                step="any"
                placeholder="0"
                autoFocus
                aria-label="Nominal"
                className="w-full max-w-[240px] bg-transparent text-center text-[32px] font-bold tracking-[-0.02em] text-ink placeholder:text-faint focus:outline-none tabular"
              />
            </div>
          </div>

          <div className={type === 'TRANSFER' ? 'grid grid-cols-2 gap-3' : ''}>
            <Field label={type === 'TRANSFER' ? 'Dari rekening' : 'Rekening'}>
              <select
                value={bankId}
                onChange={(e) => setBankId(e.target.value)}
                required
                className={inputClass + ' appearance-none'}
              >
                {bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bank_name}{acc.account_number ? ` · ${acc.account_number.slice(-4)}` : ''}
                  </option>
                ))}
              </select>
            </Field>
            {type === 'TRANSFER' && (
              <Field label="Ke rekening">
                <select
                  value={toBankId}
                  onChange={(e) => setToBankId(e.target.value)}
                  required
                  className={inputClass + ' appearance-none'}
                >
                  <option value="">Pilih…</option>
                  {otherAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.bank_name}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {type === 'TRANSFER' && otherAccounts.length === 0 && (
            <p className="text-[13px] text-warning">Butuh minimal dua rekening untuk transfer. Tambahkan rekening lain dulu.</p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Kategori">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass + ' appearance-none'}
              >
                {TRANSACTION_CATEGORIES[type].map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal & waktu">
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Catatan" hint="opsional">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: makan siang"
              className={inputClass}
            />
          </Field>

          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-[14px] px-3.5 py-3 text-[13px] font-medium ${
                feedback.type === 'success' ? 'bg-positive/12 text-positive' : 'bg-negative/12 text-negative'
              }`}
            >
              {feedback.type === 'success'
                ? <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" />
                : <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}
        </form>
      )}
    </Sheet>
  );
};
