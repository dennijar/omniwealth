import React, { useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft, ArrowUpRight, ChevronRight, Landmark, Lightbulb,
  Plus, RefreshCw, Target, TrendingUp, Wallet,
} from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, IconButton, PageHeader, Skeleton,
} from '../components/ui';
import { useFiatStore } from '../store/useFiatStore';
import { useMarketStore } from '../store/useMarketStore';
import { useNetWorthStore } from '../store/useNetWorthStore';
import { useInsightStore } from '../store/useInsightStore';
import { useMoney } from '../hooks/useMoney';
import { getCurrentMonthYear } from '../utils/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { requestUiAction, type UiAction } from '../lib/uiActions';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(d);
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { money, compact, signed, percent } = useMoney();
  const signedCompact = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${compact(Math.abs(value))}`;

  const bankAccounts = useFiatStore((s) => s.bankAccounts);
  const transactions = useFiatStore((s) => s.transactions);
  const budgets = useFiatStore((s) => s.budgets);
  const getBalanceByBank = useFiatStore((s) => s.getBalanceByBank);

  const assets = useMarketStore((s) => s.assets);
  const enrichedAssets = useMarketStore((s) => s.enrichedAssets);
  const isSyncing = useMarketStore((s) => s.isSyncing);
  const lastSyncedAt = useMarketStore((s) => s.lastSyncedAt);
  const syncErrors = useMarketStore((s) => s.syncErrors);
  const syncMarketData = useMarketStore((s) => s.syncMarketData);

  const snapshot = useNetWorthStore((s) => s.snapshot);
  const allocationSlices = useNetWorthStore((s) => s.allocationSlices);
  const computeSnapshot = useNetWorthStore((s) => s.computeSnapshot);
  const getWealthHealthScore = useNetWorthStore((s) => s.getWealthHealthScore);

  const insights = useInsightStore((s) => s.insights);
  const computeInsights = useInsightStore((s) => s.computeInsights);

  const monthYear = useMemo(() => getCurrentMonthYear(), []);

  // Recompute derived views whenever raw data changes.
  useEffect(() => {
    computeSnapshot();
    computeInsights();
  }, [bankAccounts, transactions, assets, enrichedAssets, budgets, computeSnapshot, computeInsights]);

  // Refresh market prices once when opening the dashboard.
  useEffect(() => {
    const state = useMarketStore.getState();
    if (state.assets.length > 0 && !state.isSyncing) void state.syncMarketData();
  }, []);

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

  const monthSummary = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    for (const tx of transactions) {
      if (format(new Date(tx.date), 'yyyy-MM') !== monthYear) continue;
      if (tx.type === 'INCOME') totalIncome += Number(tx.amount);
      if (tx.type === 'EXPENSE') totalExpense += Number(tx.amount);
    }
    return { totalIncome, totalExpense, netFlow: totalIncome - totalExpense };
  }, [transactions, monthYear]);

  const budgetProgress = useMemo(() => {
    const monthBudgets = budgets.filter((b) => b.month_year === monthYear);
    return monthBudgets.map((budget) => {
      const spent = transactions
        .filter((tx) => tx.type === 'EXPENSE' && tx.category === budget.category && format(new Date(tx.date), 'yyyy-MM') === monthYear)
        .reduce((sum, tx) => sum + Number(tx.amount), 0);
      const limit = Number(budget.limit_amount);
      const percentage = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
      return { category: budget.category, limit, spent, remaining: limit - spent, percentage, isOverBudget: spent > limit };
    }).sort((a, b) => b.percentage - a.percentage).slice(0, 3);
  }, [budgets, transactions, monthYear]);

  const recentTransactions = useMemo(() => {
    return [...transactions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5)
      .map((tx) => ({
        ...tx,
        balance: getBalanceByBank(tx.bank_account_id),
        bank: bankAccounts.find((acc) => acc.id === tx.bank_account_id),
      }));
  }, [transactions, bankAccounts, getBalanceByBank]);

  const healthScore = useMemo(() => (snapshot ? getWealthHealthScore() : 0), [snapshot, getWealthHealthScore]);

  const isEmpty = bankAccounts.length === 0 && assets.length === 0;
  const pnl = snapshot?.total_floating_pnl ?? 0;
  const returnPct = snapshot?.total_return_pct ?? 0;

  const handleRefresh = async () => {
    if (assets.length > 0) await syncMarketData();
    computeSnapshot();
    computeInsights();
  };

  const openAdd = (route: string, action: UiAction) => {
    navigate(route);
    requestUiAction(action);
  };

  const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Ringkasan"
        subtitle={today}
        actions={
          <IconButton onClick={() => void handleRefresh()} aria-label="Muat ulang data" disabled={isSyncing}>
            <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
          </IconButton>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 lg:px-8">
        {/* Net worth hero */}
        <Card className="p-5 sm:p-7">
          {!snapshot ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-12 w-64" />
              <Skeleton className="h-4 w-48" />
            </div>
          ) : (
            <>
              <p className="text-[13px] font-medium text-muted">Total kekayaan bersih</p>
              <p className="mt-1 text-[38px] sm:text-[50px] font-bold leading-[1.05] tracking-[-0.04em] text-ink tabular">
                {money(snapshot.net_worth)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge tone={pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral'}>
                  {pnl >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}
                  {signed(pnl)} ({percent(returnPct)})
                </Badge>
                <span className="text-[13px] text-faint">Skor kesehatan {healthScore}/100</span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-hairline pt-5">
                <div className="min-w-0">
                  <p className="text-[12px] text-faint">Kas & bank</p>
                  <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-ink tabular">{compact(snapshot.total_fiat)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] text-faint">Investasi</p>
                  <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-ink tabular">{compact(snapshot.total_investments)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] text-faint">Arus kas bulan ini</p>
                  <p className={`mt-1 truncate text-[15px] sm:text-[17px] font-semibold tabular ${snapshot.monthly_net_flow >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {signedCompact(snapshot.monthly_net_flow)}
                  </p>
                </div>
              </div>
            </>
          )}

          {isEmpty && (
            <div className="mt-6 flex flex-col gap-2.5 border-t border-hairline pt-5 sm:flex-row">
              <Button variant="primary" onClick={() => openAdd('/fiat', 'bank')}>
                <Plus size={16} /> Tambah rekening
              </Button>
              <Button variant="secondary" onClick={() => openAdd('/invest', 'asset')}>
                <Plus size={16} /> Tambah aset
              </Button>
            </div>
          )}
        </Card>

        {/* Two summary cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Link to="/fiat" className="group">
            <Card className="flex items-center gap-4 p-4 sm:p-5 transition-colors group-hover:bg-[#232325]">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-accent">
                <Wallet size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-muted">Kas & bank</p>
                <p className="mt-0.5 text-[22px] font-bold tracking-[-0.02em] text-ink tabular">{compact(totalFiat)}</p>
                <p className="mt-0.5 text-[12px] text-faint">
                  {bankAccounts.length} rekening · masuk {compact(monthSummary.totalIncome)} · keluar {compact(monthSummary.totalExpense)}
                </p>
              </div>
              <ChevronRight size={17} className="flex-shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
            </Card>
          </Link>

          <Link to="/invest" className="group">
            <Card className="flex items-center gap-4 p-4 sm:p-5 transition-colors group-hover:bg-[#232325]">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[14px] bg-[#5E5CE6]/15 text-[#8E8CFF]">
                <TrendingUp size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-muted">Investasi</p>
                <p className="mt-0.5 text-[22px] font-bold tracking-[-0.02em] text-ink tabular">{compact(snapshot?.total_investments ?? 0)}</p>
                <p className="mt-0.5 text-[12px] text-faint">
                  {enrichedAssets.length} aset · {isSyncing ? 'memperbarui harga…' : lastSyncedAt ? `harga ${new Date(lastSyncedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : 'harga belum dimuat'}
                </p>
              </div>
              <ChevronRight size={17} className="flex-shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
            </Card>
          </Link>
        </div>

        {syncErrors.length > 0 && assets.length > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-[14px] bg-warning/10 px-4 py-3 text-[13px] text-warning">
            <span>{syncErrors.length} aset memakai harga terakhir karena data pasar belum tersedia.</span>
            <button type="button" onClick={() => void syncMarketData()} className="font-semibold underline underline-offset-2">Coba lagi</button>
          </div>
        )}

        {/* Allocation */}
        {allocationSlices.length > 0 && (
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-ink">Alokasi aset</h2>
              <span className="text-[13px] text-faint">{allocationSlices.length} kelas</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
              {allocationSlices.map((slice) => (
                <div
                  key={slice.label}
                  style={{ width: `${Math.max(slice.percentage, 0)}%`, backgroundColor: slice.color }}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  title={`${slice.label} ${slice.percentage}%`}
                />
              ))}
            </div>
            <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {allocationSlices.map((slice) => (
                <li key={slice.label} className="flex items-center gap-2.5 text-[14px]">
                  <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                  <span className="flex-1 text-muted">{slice.label}</span>
                  <span className="font-medium text-ink tabular">{compact(slice.value)}</span>
                  <span className="w-12 text-right text-faint tabular">{slice.percentage.toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="grid gap-5 lg:grid-cols-5">
          {/* Recent transactions */}
          <Card className="overflow-hidden lg:col-span-3">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <h2 className="text-[17px] font-semibold text-ink">Transaksi terbaru</h2>
              <Link to="/fiat" className="text-[14px] font-medium text-accent">Semua</Link>
            </div>
            {recentTransactions.length === 0 ? (
              <EmptyState
                icon={<Landmark size={20} />}
                title="Belum ada transaksi"
                message="Catat pemasukan atau pengeluaran pertama kamu."
                action={
                  <Button variant="secondary" size="sm" onClick={() => openAdd('/fiat', 'tx')}>
                    <Plus size={14} /> Catat transaksi
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-hairline px-2 pb-2">
                {recentTransactions.map((tx) => {
                  const income = tx.type === 'INCOME';
                  const isTransfer = tx.type === 'TRANSFER';
                  return (
                    <li key={tx.id} className="flex items-center gap-3 px-3 py-3">
                      <span
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white"
                        style={{ backgroundColor: tx.bank?.color ?? '#3A3A3C' }}
                      >
                        {(tx.bank?.icon ?? tx.bank?.bank_name?.charAt(0) ?? '•').slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium text-ink">
                          {tx.description || tx.category}
                        </p>
                        <p className="truncate text-[12px] text-faint">
                          {tx.category} · {tx.bank?.bank_name ?? 'Rekening'} · {formatShortDate(tx.date)}
                        </p>
                      </div>
                      <span className={`flex-shrink-0 text-[14px] font-semibold tabular ${income ? 'text-positive' : isTransfer ? 'text-muted' : 'text-ink'}`}>
                        {income ? '+' : '−'}{money(Number(tx.amount))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <div className="space-y-5 lg:col-span-2">
            {/* Budgets */}
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-[17px] font-semibold text-ink">Anggaran bulan ini</h2>
                <Link to="/fiat" className="text-[14px] font-medium text-accent">Kelola</Link>
              </div>
              {budgetProgress.length === 0 ? (
                <div className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-4 py-3.5">
                  <Target size={18} className="flex-shrink-0 text-muted" />
                  <p className="text-[13px] leading-snug text-muted">Belum ada anggaran. Atur batas pengeluaran per kategori di halaman Kas.</p>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {budgetProgress.map((b) => (
                    <li key={b.category}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14px] font-medium text-ink">{b.category}</span>
                        <span className={`text-[12px] tabular ${b.isOverBudget ? 'text-negative' : b.percentage >= 80 ? 'text-warning' : 'text-faint'}`}>
                          {compact(b.spent)} / {compact(b.limit)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className={`h-full rounded-full ${b.isOverBudget ? 'bg-negative' : b.percentage >= 80 ? 'bg-warning' : 'bg-positive'}`}
                          style={{ width: `${Math.min(b.percentage, 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Insight */}
            <Link to="/insights" className="group block">
              <Card className="p-5 transition-colors group-hover:bg-[#232325]">
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <Lightbulb size={15} className="text-warning" /> Wawasan finansial
                </div>
                {insights ? (
                  <>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-[28px] font-bold leading-none tracking-[-0.02em] text-ink tabular">{insights.financialScore.totalScore}</span>
                      <span className="text-[13px] text-faint">/100 · nilai {insights.financialScore.grade}</span>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted">{insights.financialScore.actionableTip}</p>
                  </>
                ) : (
                  <p className="mt-2 text-[13px] text-muted">Menghitung wawasan dari transaksi kamu…</p>
                )}
                <span className="mt-3 inline-flex items-center gap-1 text-[14px] font-medium text-accent">
                  Lihat wawasan <ChevronRight size={14} />
                </span>
              </Card>
            </Link>
          </div>
        </div>

        <p className="px-1 pt-1 text-[12px] text-faint">
          {isSupabaseConfigured
            ? 'Data tersimpan di cloud dan tersinkron antar perangkat.'
            : 'Data tersimpan di perangkat ini (mode lokal).'}
        </p>
      </div>
    </div>
  );
};

export default Dashboard;
