import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, IconButton, PageHeader, SectionLabel,
  SegmentedControl, Sheet, Skeleton, inputClass,
} from '../components/ui';
import { AddAssetModal } from '../components/AddAssetModal';
import { useMarketStore, ASSET_CLASS_CONFIG } from '../store/useMarketStore';
import type { AssetClass, EnrichedAsset } from '../types/market';
import { useMoney } from '../hooks/useMoney';
import { consumePendingUiAction, onUiAction, type UiAction } from '../lib/uiActions';

type Filter = 'ALL' | AssetClass;

const CLASS_LABELS: Record<AssetClass, string> = {
  STOCK: 'Saham',
  CRYPTO: 'Crypto',
  REAL_ESTATE: 'Properti',
  COMMODITY: 'Komoditas',
  MUTUAL_FUND: 'Reksa Dana',
};

const SOURCE_META: Record<EnrichedAsset['price_source'], { label: string; tone: 'positive' | 'neutral' | 'accent' | 'negative' }> = {
  live: { label: 'Live', tone: 'positive' },
  cached: { label: 'Cache', tone: 'neutral' },
  manual: { label: 'Manual', tone: 'accent' },
  error: { label: 'Error', tone: 'negative' },
};

function timeLabel(iso: string | null): string {
  if (!iso) return 'Belum diperbarui';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Belum diperbarui';
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(d);
}

export function InvestPage() {
  const { money, compact, signed, percent } = useMoney();

  const assets = useMarketStore((s) => s.assets);
  const enrichedAssets = useMarketStore((s) => s.enrichedAssets);
  const isSyncing = useMarketStore((s) => s.isSyncing);
  const lastSyncedAt = useMarketStore((s) => s.lastSyncedAt);
  const syncErrors = useMarketStore((s) => s.syncErrors);
  const syncMarketData = useMarketStore((s) => s.syncMarketData);
  const removeAsset = useMarketStore((s) => s.removeAsset);
  const updateManualValuation = useMarketStore((s) => s.updateManualValuation);

  const [filter, setFilter] = useState<Filter>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [manualAsset, setManualAsset] = useState<{ id: string; name: string; value: string } | null>(null);
  const [manualError, setManualError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Global quick action + initial sync + periodic price refresh.
  useEffect(() => {
    const handle = (action: UiAction) => {
      if (action === 'asset') setShowAdd(true);
    };
    const unsubscribe = onUiAction(handle);
    const pending = consumePendingUiAction();
    if (pending) handle(pending);

    const sync = () => {
      const state = useMarketStore.getState();
      if (state.assets.length > 0 && !state.isSyncing) void state.syncMarketData();
    };
    sync();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, 60_000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  const totals = useMemo(() => {
    const totalValue = enrichedAssets.reduce((sum, a) => sum + a.current_value_num, 0);
    const totalCapital = enrichedAssets.reduce((sum, a) => sum + a.total_capital_num, 0);
    const totalPnl = enrichedAssets.reduce((sum, a) => sum + a.floating_pnl_num, 0);
    const returnPct = totalCapital > 0 ? (totalPnl / totalCapital) * 100 : 0;
    return { totalValue, totalCapital, totalPnl, returnPct };
  }, [enrichedAssets]);

  const filtered = useMemo(() => {
    const list = filter === 'ALL' ? enrichedAssets : enrichedAssets.filter((a) => a.asset_class === filter);
    return [...list].sort((a, b) => b.current_value_num - a.current_value_num);
  }, [enrichedAssets, filter]);

  const counts = useMemo(() => {
    const map = new Map<AssetClass, number>();
    for (const a of enrichedAssets) map.set(a.asset_class, (map.get(a.asset_class) ?? 0) + 1);
    return map;
  }, [enrichedAssets]);

  const filterOptions: ReadonlyArray<{ value: Filter; label: React.ReactNode }> = [
    { value: 'ALL', label: `Semua${enrichedAssets.length ? ` (${enrichedAssets.length})` : ''}` },
    ...(Object.keys(CLASS_LABELS) as AssetClass[])
      .filter((cls) => (counts.get(cls) ?? 0) > 0)
      .map((cls) => ({ value: cls, label: `${CLASS_LABELS[cls]} (${counts.get(cls)})` })),
  ];

  const openManual = (asset: EnrichedAsset) => {
    setManualError('');
    setManualAsset({ id: asset.id, name: asset.name, value: String(asset.manual_valuation ? Number(asset.manual_valuation) : Math.round(asset.livePrice)) });
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualAsset) return;
    const value = parseFloat(manualAsset.value);
    if (!Number.isFinite(value) || value < 0) {
      setManualError('Nilai saat ini harus berupa angka 0 atau lebih.');
      return;
    }
    await updateManualValuation(manualAsset.id, value);
    setManualAsset(null);
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    await removeAsset(confirmDelete.id);
    setBusy(false);
    setConfirmDelete(null);
  };

  const isInitialLoading = assets.length > 0 && enrichedAssets.length === 0;

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Investasi"
        subtitle="Portofolio dan harga pasar terkini"
        actions={
          <>
            <IconButton onClick={() => void syncMarketData()} disabled={isSyncing || assets.length === 0} aria-label="Perbarui harga">
              <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
            </IconButton>
            <Button variant="primary" size="sm" onClick={() => setShowAdd(true)}>
              <Plus size={14} /> Aset
            </Button>
          </>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 lg:px-8">
        {/* Summary */}
        <Card className="p-5 sm:p-6">
          <p className="text-[13px] font-medium text-muted">Total nilai investasi</p>
          <p className="mt-1 text-[34px] sm:text-[40px] font-bold leading-tight tracking-[-0.03em] text-ink tabular">
            {money(totals.totalValue)}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={totals.totalPnl > 0 ? 'positive' : totals.totalPnl < 0 ? 'negative' : 'neutral'}>
              {totals.totalPnl >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}
              {signed(totals.totalPnl)} ({percent(totals.returnPct)})
            </Badge>
            <span className="text-[13px] text-faint">Floating PnL</span>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-hairline pt-4">
            <div className="min-w-0">
              <p className="text-[12px] text-faint">Modal disetor</p>
              <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-ink tabular">{compact(totals.totalCapital)}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-faint">Jumlah aset</p>
              <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-ink tabular">{enrichedAssets.length}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-faint">Harga diperbarui</p>
              <p className="mt-1 truncate text-[15px] sm:text-[17px] font-semibold text-ink tabular">
                {isSyncing ? 'Memperbarui…' : timeLabel(lastSyncedAt)}
              </p>
            </div>
          </div>
        </Card>

        {syncErrors.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-warning/10 px-4 py-3 text-[13px] text-warning">
            <span>{syncErrors.length} aset memakai harga terakhir karena data pasar belum tersedia.</span>
            <button type="button" onClick={() => void syncMarketData()} className="font-semibold underline underline-offset-2">Coba lagi</button>
          </div>
        )}

        {/* Portfolio list */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionLabel>Portofolio</SectionLabel>
            {enrichedAssets.length > 0 && (
              <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} size="sm" />
            )}
          </div>

          <Card className="overflow-hidden">
            {assets.length === 0 ? (
              <EmptyState
                icon={<TrendingUp size={20} />}
                title="Belum ada aset"
                message="Tambahkan saham, crypto, properti, atau reksa dana. Harga saham & crypto diperbarui otomatis."
                action={<Button variant="primary" size="sm" onClick={() => setShowAdd(true)}><Plus size={14} /> Tambah aset</Button>}
              />
            ) : isInitialLoading ? (
              <div className="space-y-4 p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-[13px]" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-4 w-24" />
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={<TrendingUp size={20} />} title="Tidak ada aset di kategori ini" />
            ) : (
              <ul className="divide-y divide-hairline">
                {filtered.map((asset) => {
                  const cfg = ASSET_CLASS_CONFIG[asset.asset_class];
                  const src = SOURCE_META[asset.price_source] ?? SOURCE_META.cached;
                  const pnl = asset.floating_pnl_num;
                  const isManual = asset.asset_class !== 'STOCK' && asset.asset_class !== 'CRYPTO';
                  return (
                    <li key={asset.id} className="group flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:flex-nowrap sm:px-5">
                      <span
                        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[13px] text-[12px] font-bold text-white"
                        style={{ backgroundColor: cfg.color }}
                      >
                        {(asset.symbol ?? asset.name).replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate text-[15px] font-semibold text-ink">{asset.name}</span>
                          {asset.symbol && <span className="text-[12px] font-medium text-faint">{asset.symbol}</span>}
                          <Badge tone={src.tone} className="px-2 py-0.5 text-[10px]">{src.label}</Badge>
                        </div>
                        <p className="mt-0.5 truncate text-[12px] text-faint tabular">
                          {CLASS_LABELS[asset.asset_class]} · {Number(asset.quantity).toLocaleString('id-ID', { maximumFractionDigits: 8 })} unit × {money(asset.live_price_num)}
                        </p>
                      </div>

                      <div className="ml-auto text-right sm:ml-0 sm:min-w-[132px]">
                        <p className="text-[15px] font-semibold text-ink tabular">{money(asset.current_value_num)}</p>
                        <p className={`text-[12px] font-medium tabular ${pnl > 0 ? 'text-positive' : pnl < 0 ? 'text-negative' : 'text-faint'}`}>
                          {signed(pnl)} ({percent(asset.return_pct_num)})
                        </p>
                      </div>

                      <div className="flex flex-shrink-0 items-center gap-1">
                        {isManual && (
                          <IconButton aria-label={`Ubah nilai ${asset.name}`} className="h-8 w-8" onClick={() => openManual(asset)}>
                            <Pencil size={14} />
                          </IconButton>
                        )}
                        <IconButton
                          aria-label={`Hapus ${asset.name}`}
                          className="h-8 w-8 hover:text-negative"
                          onClick={() => setConfirmDelete({ id: asset.id, name: asset.name })}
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

        <p className="px-1 text-[12px] leading-relaxed text-faint">
          Sumber harga: Yahoo Finance untuk saham (IDX &amp; AS) dan CoinGecko untuk crypto, dengan fallback otomatis.
          Harga saham AS dan aset berdenominasi USD dikonversi ke IDR memakai kurs acuan.
        </p>
      </div>

      {showAdd && <AddAssetModal onClose={() => setShowAdd(false)} />}

      {manualAsset && (
        <Sheet
          title="Ubah nilai aset"
          subtitle={manualAsset.name}
          onClose={() => setManualAsset(null)}
          footer={
            <Button type="submit" form="manual-form" variant="primary" size="lg" className="w-full">
              Simpan nilai
            </Button>
          }
        >
          <form id="manual-form" onSubmit={handleManualSubmit} className="space-y-4 pb-2">
            <Field label="Nilai saat ini (IDR)">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                autoFocus
                value={manualAsset.value}
                onChange={(e) => setManualAsset({ ...manualAsset, value: e.target.value })}
                className={inputClass + ' tabular'}
              />
            </Field>
            <p className="text-[12px] leading-relaxed text-faint">
              Nilai ini adalah total penilaian aset saat ini (bukan per unit) dan dipakai untuk menghitung PnL.
            </p>
            {manualError && <p className="text-[13px] font-medium text-negative">{manualError}</p>}
          </form>
        </Sheet>
      )}

      {confirmDelete && (
        <Sheet
          title={`Hapus ${confirmDelete.name}?`}
          onClose={() => !busy && setConfirmDelete(null)}
          size="sm"
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="destructive" size="lg" className="w-full" disabled={busy} onClick={() => void handleDelete()}>
                {busy ? 'Menghapus…' : 'Hapus aset'}
              </Button>
              <Button variant="secondary" size="lg" className="w-full" disabled={busy} onClick={() => setConfirmDelete(null)}>
                Batal
              </Button>
            </div>
          }
        >
          <p className="pb-2 text-[14px] leading-relaxed text-muted">
            Aset ini akan dihapus dari portofolio. Riwayat harga pasar tidak terpengaruh.
          </p>
        </Sheet>
      )}
    </div>
  );
}

export default InvestPage;
