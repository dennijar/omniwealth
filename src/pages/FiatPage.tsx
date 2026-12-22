import React, { useEffect, useMemo, useState } from 'react';
import { format, subMonths } from 'date-fns';
import {
  ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus,
  ReceiptText, Target, Trash2, Wallet,
} from 'lucide-react';
import {
  Button, Card, EmptyState, Field, IconButton, PageHeader, SectionLabel,
  Sheet, inputClass,
} from '../components/ui';
import { TransactionModal } from '../components/TransactionModal';
import { AddBankModal } from '../components/AddBankModal';
import { useFiatStore, TRANSACTION_CATEGORIES } from '../store/useFiatStore';
import { useMoney } from '../hooks/useMoney';
import { consumePendingUiAction, onUiAction, type UiAction } from '../lib/uiActions';

type ConfirmTarget =
  | { kind: 'bank'; id: string; title: string; message: string }
  | { kind: 'tx'; id: string; title: string; message: string }
  | { kind: 'budget'; id: string; title: string; message: string };

function formatTxDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

export function FiatPage() {
  const { money, compact } = useMoney();
  const signedCompact = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${compact(Math.abs(value))}`;

  const bankAccounts = useFiatStore((s) => s.bankAccounts);
  const transactions = useFiatStore((s) => s.transactions);
  const budgets = useFiatStore((s) => s.budgets);
  const getBalanceByBank = useFiatStore((s) => s.getBalanceByBank);
  const removeBankAccount = useFiatStore((s) => s.removeBankAccount);
  const removeTransaction = useFiatStore((s) => s.removeTransaction);
  const upsertBudget = useFiatStore((s) => s.upsertBudget);
  const removeBudget = useFiatStore((s) => s.removeBudget);

  const [showTx, setShowTx] = useState(false);
  const [showBank, setShowBank] = useState(false);
  const [offset, setOffset] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [budgetSheet, setBudgetSheet] = useState<{ category: string; limit: string; editing: boolean } | null>(null);
  const [budgetError, setBudgetError] = useState('');

  // Global quick actions (FAB / dashboard buttons) open the right sheet.
  useEffect(() => {
    const handle = (action: UiAction) => {
      if (action === 'tx') setShowTx(true);
      if (action === 'bank') setShowBank(true);
    };
    const unsubscribe = onUiAction(handle);
    const pending = consumePendingUiAction();
    if (pending) handle(pending);
    return unsubscribe;
  }, []);

  const monthDate = useMemo(() => subMonths(new Date(), offset), [offset]);
  const monthYear = useMemo(() => format(monthDate, 'yyyy-MM'), [monthDate]);
  const monthLabel = useMemo(
    () => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(monthDate),
    [monthDate],
  );

  const monthTx = useMemo(
    () => transactions.filter((tx) => format(new Date(tx.date), 'yyyy-MM') === monthYear),
    [transactions, monthYear],
  );

  const totalFiat = useMemo(() => {
    const balances = new Map(bankAccounts.map((acc) => [acc.id, Number(acc.initial_balance)]));
    for (const tx of transactions) {
      const amount = Number(tx.amount);
      const current = balances.get(tx.bank_account_id) ?? 0;
      if (tx.type === 'INCOME') balances.set(tx.bank_account_id, current + amount);
      else if (tx.type === 'EXPENSE' || tx.type === 'TRANSFER') balances.set(tx.bank_account_id, current - amount);
    }
    return [...balances.values()].reduce((sum, value) => sum + value, 0);
  }, [bankAccounts, transactions]);

  const summary = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    for (const tx of monthTx) {
      if (tx.type === 'INCOME') totalIncome += Number(tx.amount);
      if (tx.type === 'EXPENSE') totalExpense += Number(tx.amount);
    }
    return { totalIncome, totalExpense, netFlow: totalIncome - totalExpense };
  }, [monthTx]);

  const progressByCategory = useMemo(() => {
    const map = new Map<string, { spent: number; limit: number; remaining: number; percentage: number; isOverBudget: boolean }>();
    for (const budget of budgets.filter((b) => b.month_year === monthYear)) {
      const spent = monthTx
        .filter((tx) => tx.type === 'EXPENSE' && tx.category === budget.category)
        .reduce((sum, tx) => sum + Number(tx.amount), 0);
      const limit = Number(budget.limit_amount);
      map.set(budget.category, {
        spent,
        limit,
        remaining: limit - spent,
        percentage: limit > 0 ? Math.min((spent / limit) * 100, 100) : 0,
        isOverBudget: spent > limit,
      });
    }
    return map;
  }, [budgets, monthTx, monthYear]);

  const monthBudgets = useMemo(() => budgets.filter((b) => b.month_year === monthYear), [budgets, monthYear]);
  const monthTransactions = useMemo(() => {
    return [...monthTx]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .map((tx) => ({ ...tx, bank: bankAccounts.find((acc) => acc.id === tx.bank_account_id) }));
  }, [monthTx, bankAccounts]);

  const openBudgetAdd = () => {
    const used = new Set(monthBudgets.map((b) => b.category));
    const nextCategory = TRANSACTION_CATEGORIES.EXPENSE.find((c) => !used.has(c)) ?? TRANSACTION_CATEGORIES.EXPENSE[0];
    setBudgetError('');
    setBudgetSheet({ category: nextCategory, limit: '', editing: false });
  };

  const openBudgetEdit = (category: string, limit: string) => {
    setBudgetError('');
    setBudgetSheet({ category, limit: String(Number(limit)), editing: true });
  };

  const handleBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetSheet) return;
    const limit = parseFloat(budgetSheet.limit);
    if (!Number.isFinite(limit) || limit <= 0) {
      setBudgetError('Batas anggaran harus lebih dari 0.');
      return;
    }
    const saved = await upsertBudget({ month_year: monthYear, category: budgetSheet.category, limit_amount: limit });
    if (!saved) {
      setBudgetError('Gagal menyimpan anggaran.');
      return;
    }
    setBudgetSheet(null);
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    if (confirm.kind === 'bank') await removeBankAccount(confirm.id);
    if (confirm.kind === 'tx') await removeTransaction(confirm.id);
    if (confirm.kind === 'budget') await removeBudget(confirm.id);
    setBusy(false);
    setConfirm(null);
  };

  const canGoNext = offset > 0;

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Kas & Bank"
        subtitle="Rekening, transaksi, dan anggaran bulanan"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowBank(true)} aria-label="Tambah rekening">
              <Plus size={14} /> <span className="hidden sm:inline">Rekening</span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => setShowTx(true)}>
              <Plus size={14} /> Transaksi
            </Button>
          </>
        }
      />

      <div className="space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Balance + month summary */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted">Total saldo</p>
              <p className="mt-1 text-[34px] sm:text-[40px] font-bold leading-tight tracking-[-0.03em] text-ink tabular">
                {money(totalFiat)}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => setOffset((v) => v + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-3 hover:text-ink"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="min-w-[124px] text-center text-[13px] font-semibold capitalize text-ink">{monthLabel}</span>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                disabled={!canGoNext}
                onClick={() => setOffset((v) => Math.max(0, v - 1))}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-3 hover:text-ink disabled:opacity-30"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-hairline pt-4">
            <div>
              <p className="flex items-center gap-1 text-[12px] text-faint"><ArrowDownLeft size={13} className="text-positive" /> Pemasukan</p>
              <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-positive tabular">{compact(summary.totalIncome)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[12px] text-faint"><ArrowUpRight size={13} className="text-negative" /> Pengeluaran</p>
              <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-negative tabular">{compact(summary.totalExpense)}</p>
            </div>
            <div>
              <p className="text-[12px] text-faint">Arus bersih</p>
              <p className={`mt-1 truncate text-[15px] sm:text-[17px] font-semibold tabular ${summary.netFlow >= 0 ? 'text-ink' : 'text-negative'}`}>
                {signedCompact(summary.netFlow)}
              </p>
            </div>
          </div>
        </Card>

        {/* Bank accounts */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Rekening · {bankAccounts.length}</SectionLabel>
            <button type="button" onClick={() => setShowBank(true)} className="text-[13px] font-medium text-accent">Tambah</button>
          </div>
          {bankAccounts.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Wallet size={20} />}
                title="Belum ada rekening"
                message="Tambahkan bank, e-wallet, atau kas tunai untuk mulai mencatat."
                action={<Button variant="primary" size="sm" onClick={() => setShowBank(true)}><Plus size={14} /> Tambah rekening</Button>}
              />
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {bankAccounts.map((acc) => {
                const balance = getBalanceByBank(acc.id);
                return (
                  <Card key={acc.id} className="flex items-center gap-3.5 p-4">
                    <span
                      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[13px] text-[15px] font-bold text-white"
                      style={{ backgroundColor: acc.color }}
                    >
                      {acc.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-ink">{acc.bank_name}</p>
                      <p className="truncate text-[12px] text-faint">
                        {acc.account_number ? `•••• ${acc.account_number.slice(-4)} · ` : ''}{acc.currency}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`text-[15px] font-semibold tabular ${balance < 0 ? 'text-negative' : 'text-ink'}`}>{compact(balance)}</p>
                      <p className="text-[11px] text-faint tabular">{money(balance)}</p>
                    </div>
                    <IconButton
                      aria-label={`Hapus rekening ${acc.bank_name}`}
                      className="h-8 w-8 hover:text-negative"
                      onClick={() => setConfirm({
                        kind: 'bank',
                        id: acc.id,
                        title: `Hapus rekening ${acc.bank_name}?`,
                        message: 'Rekening beserta transaksi yang terkait akan dihapus permanen.',
                      })}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Budgets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Anggaran · {monthLabel}</SectionLabel>
            <button type="button" onClick={openBudgetAdd} className="text-[13px] font-medium text-accent">Tambah anggaran</button>
          </div>
          <Card className="overflow-hidden">
            {monthBudgets.length === 0 ? (
              <EmptyState
                icon={<Target size={20} />}
                title="Belum ada anggaran bulan ini"
                message="Atur batas pengeluaran per kategori. Kamu akan dapat notifikasi saat pemakaian mencapai 80%."
                action={<Button variant="secondary" size="sm" onClick={openBudgetAdd}><Plus size={14} /> Tambah anggaran</Button>}
              />
            ) : (
              <ul className="divide-y divide-hairline">
                {monthBudgets.map((b) => {
                  const p = progressByCategory.get(b.category);
                  const pct = p ? Math.min(p.percentage, 100) : 0;
                  return (
                    <li key={b.id} className="flex items-center gap-4 px-4 sm:px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[15px] font-medium text-ink">{b.category}</span>
                          <span className="flex-shrink-0 text-[13px] text-muted tabular">
                            {compact(p?.spent ?? 0)} <span className="text-faint">/ {compact(Number(b.limit_amount))}</span>
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div
                            className={`h-full rounded-full ${p?.isOverBudget ? 'bg-negative' : pct >= 80 ? 'bg-warning' : 'bg-positive'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className={`mt-1.5 text-[12px] ${p?.isOverBudget ? 'text-negative' : 'text-faint'}`}>
                          {p?.isOverBudget
                            ? `Melebihi anggaran ${compact(Math.abs(p.remaining))}`
                            : `Sisa ${compact(p?.remaining ?? Number(b.limit_amount))}`}
                        </p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-1">
                        <IconButton aria-label={`Ubah anggaran ${b.category}`} className="h-8 w-8" onClick={() => openBudgetEdit(b.category, b.limit_amount)}>
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton
                          aria-label={`Hapus anggaran ${b.category}`}
                          className="h-8 w-8 hover:text-negative"
                          onClick={() => setConfirm({
                            kind: 'budget',
                            id: b.id,
                            title: `Hapus anggaran ${b.category}?`,
                            message: 'Batas anggaran kategori ini untuk bulan terpilih akan dihapus.',
                          })}
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>

        {/* Transactions */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Transaksi · {monthLabel}</SectionLabel>
            <button type="button" onClick={() => setShowTx(true)} className="text-[13px] font-medium text-accent">Catat transaksi</button>
          </div>
          <Card className="overflow-hidden">
            {monthTransactions.length === 0 ? (
              <EmptyState
                icon={<ReceiptText size={20} />}
                title="Belum ada transaksi bulan ini"
                message="Catat pemasukan atau pengeluaran agar laporan dan anggaran akurat."
                action={<Button variant="secondary" size="sm" onClick={() => setShowTx(true)}><Plus size={14} /> Catat transaksi</Button>}
              />
            ) : (
              <ul className="divide-y divide-hairline">
                {monthTransactions.map((tx) => {
                  const income = tx.type === 'INCOME';
                  const transfer = tx.type === 'TRANSFER';
                  return (
                    <li key={tx.id} className="group flex items-center gap-3 px-4 sm:px-5 py-3.5">
                      <span
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                        style={{ backgroundColor: tx.bank?.color ?? '#3A3A3C' }}
                      >
                        {(tx.bank?.icon ?? tx.bank?.bank_name?.charAt(0) ?? '•').slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium text-ink">{tx.description || tx.category}</p>
                        <p className="truncate text-[12px] text-faint">
                          {tx.category} · {tx.bank?.bank_name ?? 'Rekening'} · {formatTxDate(tx.date)}
                        </p>
                      </div>
                      <span className={`flex-shrink-0 text-[14px] font-semibold tabular ${income ? 'text-positive' : transfer ? 'text-muted' : 'text-ink'}`}>
                        {income ? '+' : '−'}{money(Number(tx.amount))}
                      </span>
                      <IconButton
                        aria-label="Hapus transaksi"
                        className="h-8 w-8 opacity-100 hover:text-negative sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        onClick={() => setConfirm({
                          kind: 'tx',
                          id: tx.id,
                          title: 'Hapus transaksi ini?',
                          message: `${tx.description || tx.category} sebesar ${money(Number(tx.amount))} akan dihapus dan saldo diperbarui.`,
                        })}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>

      {/* Modals */}
      {showTx && <TransactionModal onClose={() => setShowTx(false)} />}
      {showBank && <AddBankModal onClose={() => setShowBank(false)} />}

      {budgetSheet && (
        <Sheet
          title={budgetSheet.editing ? 'Ubah anggaran' : 'Tambah anggaran'}
          subtitle={monthLabel}
          onClose={() => setBudgetSheet(null)}
          footer={
            <Button type="submit" form="budget-form" variant="primary" size="lg" className="w-full">
              Simpan anggaran
            </Button>
          }
        >
          <form id="budget-form" onSubmit={handleBudgetSubmit} className="space-y-4 pb-2">
            <Field label="Kategori pengeluaran">
              <select
                value={budgetSheet.category}
                onChange={(e) => setBudgetSheet({ ...budgetSheet, category: e.target.value })}
                disabled={budgetSheet.editing}
                className={inputClass + ' appearance-none disabled:opacity-60'}
              >
                {TRANSACTION_CATEGORIES.EXPENSE.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </Field>
            <Field label="Batas anggaran (IDR)">
              <input
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                required
                autoFocus
                value={budgetSheet.limit}
                onChange={(e) => setBudgetSheet({ ...budgetSheet, limit: e.target.value })}
                placeholder="Contoh: 1500000"
                className={inputClass + ' tabular'}
              />
            </Field>
            <p className="text-[12px] leading-relaxed text-faint">
              Jika kategori yang sama sudah punya anggaran di bulan ini, nilainya akan diperbarui.
            </p>
            {budgetError && <p className="text-[13px] font-medium text-negative">{budgetError}</p>}
          </form>
        </Sheet>
      )}

      {confirm && (
        <Sheet
          title={confirm.title}
          onClose={() => !busy && setConfirm(null)}
          size="sm"
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="destructive" size="lg" className="w-full" disabled={busy} onClick={() => void handleConfirm()}>
                {busy ? 'Menghapus…' : 'Hapus'}
              </Button>
              <Button variant="secondary" size="lg" className="w-full" disabled={busy} onClick={() => setConfirm(null)}>
                Batal
              </Button>
            </div>
          }
        >
          <p className="pb-2 text-[14px] leading-relaxed text-muted">{confirm.message}</p>
        </Sheet>
      )}
    </div>
  );
}

export default FiatPage;
