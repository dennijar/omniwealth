import { useEffect, useMemo } from 'react';
import {
  ArrowDownRight, ArrowUpRight, CalendarClock, Flame, Lightbulb, PiggyBank,
  ReceiptText, RefreshCw, ShieldCheck, TrendingDown, TrendingUp,
} from 'lucide-react';
import { Badge, Card, IconButton, PageHeader, Skeleton } from '../components/ui';
import { useInsightStore } from '../store/useInsightStore';
import { useFiatStore } from '../store/useFiatStore';
import { useMarketStore } from '../store/useMarketStore';
import { useNetWorthStore } from '../store/useNetWorthStore';
import { useMoney } from '../hooks/useMoney';

const EMERGENCY_META = {
  CRITICAL: { label: 'Kritis', tone: 'negative' as const },
  WARNING: { label: 'Perlu perhatian', tone: 'warning' as const },
  SAFE: { label: 'Aman', tone: 'positive' as const },
  EXCELLENT: { label: 'Sangat aman', tone: 'positive' as const },
};

const GRADE_TONE: Record<string, 'positive' | 'accent' | 'warning' | 'negative'> = {
  'A+': 'positive',
  A: 'positive',
  B: 'accent',
  C: 'warning',
  D: 'negative',
  F: 'negative',
};

const TREND_META = {
  INCREASING: { label: 'Meningkat', cls: 'text-negative', Icon: TrendingUp },
  DECREASING: { label: 'Menurun', cls: 'text-positive', Icon: TrendingDown },
  STABLE: { label: 'Stabil', cls: 'text-muted', Icon: ArrowDownRight },
};

function MetricBar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[13px] text-muted">{label}</span>
        <span className="text-[13px] font-semibold text-ink tabular">{Math.round(pct)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full ${pct >= 70 ? 'bg-positive' : pct >= 40 ? 'bg-warning' : 'bg-negative'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function InsightsPage() {
  const { money, compact } = useMoney();

  const insights = useInsightStore((s) => s.insights);
  const computeInsights = useInsightStore((s) => s.computeInsights);
  const error = useInsightStore((s) => s.error);
  const transactions = useFiatStore((s) => s.transactions);
  const budgets = useFiatStore((s) => s.budgets);
  const assets = useMarketStore((s) => s.assets);
  const enrichedAssets = useMarketStore((s) => s.enrichedAssets);
  const computeSnapshot = useNetWorthStore((s) => s.computeSnapshot);

  const recompute = () => {
    computeSnapshot();
    computeInsights();
  };

  useEffect(() => {
    recompute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, budgets, assets, enrichedAssets]);

  const topCategories = useMemo(() => {
    if (!insights) return [];
    return Object.entries(insights.burnRate.byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [insights]);

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Wawasan"
        subtitle="Analisis otomatis dari transaksi dan portofolio kamu"
        actions={
          <IconButton onClick={recompute} aria-label="Hitung ulang wawasan">
            <RefreshCw size={16} />
          </IconButton>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 lg:px-8">
        {!insights ? (
          <>
            <Card className="space-y-4 p-5 sm:p-6">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-12 w-40" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </Card>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="h-52 p-5"><Skeleton className="h-full w-full" /></Card>
              <Card className="h-52 p-5"><Skeleton className="h-full w-full" /></Card>
            </div>
          </>
        ) : (
          <>
            {error && (
              <div className="rounded-[14px] bg-negative/10 px-4 py-3 text-[13px] text-negative">
                Sebagian perhitungan gagal: {error}
              </div>
            )}

            {/* Financial score */}
            <Card className="p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <div className="flex items-center gap-4 sm:w-56 sm:flex-col sm:items-start">
                  <div>
                    <p className="text-[13px] font-medium text-muted">Skor finansial</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-[44px] font-bold leading-none tracking-[-0.03em] text-ink tabular">
                        {insights.financialScore.totalScore}
                      </span>
                      <span className="text-[15px] text-faint">/100</span>
                    </div>
                  </div>
                  <Badge tone={GRADE_TONE[insights.financialScore.grade] ?? 'neutral'} className="text-[13px]">
                    Nilai {insights.financialScore.grade}
                  </Badge>
                </div>

                <div className="grid flex-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                  <MetricBar label="Rasio tabungan" value={insights.financialScore.breakdown.savingsRatio} />
                  <MetricBar label="Disiplin anggaran" value={insights.financialScore.breakdown.budgetDiscipline} />
                  <MetricBar label="Konsistensi catatan" value={insights.financialScore.breakdown.transactionConsistency} />
                  <MetricBar label="Kontrol pengeluaran" value={insights.financialScore.breakdown.expenseControl} />
                </div>
              </div>

              <div className="mt-5 flex items-start gap-3 rounded-[16px] bg-surface-2 px-4 py-3.5">
                <Lightbulb size={17} className="mt-0.5 flex-shrink-0 text-warning" />
                <p className="text-[14px] leading-relaxed text-ink">{insights.financialScore.actionableTip}</p>
              </div>
            </Card>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Emergency fund */}
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-positive/12 text-positive">
                      <ShieldCheck size={18} />
                    </span>
                    <div>
                      <h2 className="text-[17px] font-semibold text-ink">Dana darurat</h2>
                      <p className="text-[12px] text-faint">Target {insights.emergencyFund.targetMonths} bulan pengeluaran</p>
                    </div>
                  </div>
                  <Badge tone={EMERGENCY_META[insights.emergencyFund.status].tone}>
                    {EMERGENCY_META[insights.emergencyFund.status].label}
                  </Badge>
                </div>

                <p className="mt-4 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
                  {insights.emergencyFund.monthlyAvgExpense > 0
                    ? insights.emergencyFund.displayRunway
                    : 'Belum ada pengeluaran tercatat'}
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-positive"
                    style={{ width: `${Math.min(100, insights.emergencyFund.coveragePercent)}%` }}
                  />
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-2 text-[12px] text-faint">
                  <span>Cakupan {Math.round(insights.emergencyFund.coveragePercent)}%</span>
                  <span>Saldo kas {compact(insights.emergencyFund.totalFiatBalance)}</span>
                </div>
                {insights.emergencyFund.shortfallAmount > 0 && (
                  <p className="mt-3 text-[13px] leading-relaxed text-muted">
                    Kekurangan sekitar <span className="font-semibold text-ink">{compact(insights.emergencyFund.shortfallAmount)}</span> untuk mencapai target {insights.emergencyFund.targetMonths} bulan.
                  </p>
                )}
              </Card>

              {/* Burn rate */}
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-warning/12 text-warning">
                      <Flame size={18} />
                    </span>
                    <div>
                      <h2 className="text-[17px] font-semibold text-ink">Laju pengeluaran</h2>
                      <p className="text-[12px] text-faint">Rata-rata 90 hari terakhir</p>
                    </div>
                  </div>
                  {(() => {
                    const meta = TREND_META[insights.burnRate.trend];
                    const Icon = meta.Icon;
                    return (
                      <span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${meta.cls}`}>
                        <Icon size={13} /> {meta.label} {insights.burnRate.trendPercent !== 0 ? `${Math.abs(insights.burnRate.trendPercent).toFixed(1)}%` : ''}
                      </span>
                    );
                  })()}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-[12px] text-faint">Per hari</p>
                    <p className="mt-0.5 text-[16px] font-semibold text-ink tabular">{compact(insights.burnRate.dailyAvg)}</p>
                  </div>
                  <div>
                    <p className="text-[12px] text-faint">Per minggu</p>
                    <p className="mt-0.5 text-[16px] font-semibold text-ink tabular">{compact(insights.burnRate.weeklyAvg)}</p>
                  </div>
                  <div>
                    <p className="text-[12px] text-faint">Per bulan</p>
                    <p className="mt-0.5 text-[16px] font-semibold text-ink tabular">{compact(insights.burnRate.monthlyAvg)}</p>
                  </div>
                </div>

                {topCategories.length > 0 ? (
                  <ul className="mt-4 space-y-2 border-t border-hairline pt-4">
                    {topCategories.map(([category, amount]) => (
                      <li key={category} className="flex items-center justify-between text-[13px]">
                        <span className="text-muted">{category}</span>
                        <span className="font-medium text-ink tabular">{compact(amount)} / bln</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 border-t border-hairline pt-4 text-[13px] text-faint">
                    Catat beberapa pengeluaran agar kategori teratas muncul di sini.
                  </p>
                )}
              </Card>

              {/* Wealth projection */}
              <Card className="p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-accent-soft text-accent">
                    <PiggyBank size={18} />
                  </span>
                  <div>
                    <h2 className="text-[17px] font-semibold text-ink">Proyeksi kekayaan</h2>
                    <p className="text-[12px] text-faint">{insights.wealthProjection.months} bulan ke depan</p>
                  </div>
                </div>
                {insights.wealthProjection.hasEnoughData ? (
                  <>
                    <p className="mt-4 text-[30px] font-bold leading-tight tracking-[-0.02em] text-ink tabular">
                      {money(insights.wealthProjection.projectedNetWorth)}
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      Dengan asumsi tabungan <span className="font-semibold text-ink">{compact(insights.wealthProjection.projectedSavings)}/bulan</span> ({insights.wealthProjection.assumedSavingsRate.toFixed(1)}% dari pemasukan).
                    </p>
                  </>
                ) : (
                  <p className="mt-4 text-[13px] leading-relaxed text-muted">
                    Belum cukup data pemasukan rutin untuk membuat proyeksi. Catat pemasukan bulanan agar proyeksi muncul.
                  </p>
                )}
              </Card>

              {/* Ghost expenses */}
              <Card className="p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[#BF5AF2]/15 text-[#D69BFF]">
                    <CalendarClock size={18} />
                  </span>
                  <div>
                    <h2 className="text-[17px] font-semibold text-ink">Langganan & tagihan berulang</h2>
                    <p className="text-[12px] text-faint">Pengeluaran yang muncul berulang tiap bulan</p>
                  </div>
                </div>
                {insights.ghostExpenses.detected.length > 0 ? (
                  <>
                    <ul className="mt-4 divide-y divide-hairline">
                      {insights.ghostExpenses.detected.slice(0, 5).map((g) => (
                        <li key={g.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-medium text-ink">{g.description || g.category}</p>
                            <p className="text-[12px] text-faint">{g.category} · {g.frequency}× dalam 6 bulan</p>
                          </div>
                          <span className="flex-shrink-0 text-[14px] font-semibold text-ink tabular">{compact(g.amount)}/bln</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-[13px] text-muted">
                      Total potensi bocor <span className="font-semibold text-ink">{compact(insights.ghostExpenses.totalMonthlyDrain)}/bulan</span> atau {compact(insights.ghostExpenses.totalAnnualDrain)}/tahun.
                    </p>
                  </>
                ) : (
                  <p className="mt-4 text-[13px] leading-relaxed text-muted">
                    Belum terdeteksi langganan berulang. Semakin banyak riwayat transaksi, semakin akurat deteksinya.
                  </p>
                )}
              </Card>
            </div>

            {/* Lifestyle inflation */}
            <Card className="flex items-start gap-3 p-5">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[13px] bg-surface-2 text-muted">
                {insights.lifestyleInflation.detected ? <ArrowUpRight size={18} /> : <ReceiptText size={18} />}
              </span>
              <div>
                <p className="text-[15px] font-semibold text-ink">Gaya hidup</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  {!insights.lifestyleInflation.hasEnoughData
                    ? 'Butuh minimal 2 bulan data pengeluaran untuk mendeteksi inflasi gaya hidup.'
                    : insights.lifestyleInflation.detected
                      ? `Pengeluaran naik rata-rata ${insights.lifestyleInflation.averageMonthlyExpenseGrowth.toFixed(1)}%/bulan, tertinggi di ${insights.lifestyleInflation.highestInflationCategory}.`
                      : 'Tidak terdeteksi kenaikan gaya hidup yang berarti.'}
                </p>
              </div>
            </Card>

            <p className="px-1 text-[12px] text-faint">
              Dianalisis {new Date(insights.generatedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} · {insights.burnRate.sampleCount} transaksi pengeluaran · bukan nasihat keuangan resmi.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default InsightsPage;
