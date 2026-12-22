// ============================================================
// OmniWealth – AddAssetModal
// Tambah aset investasi + cek harga live sebelum disimpan.
// ============================================================

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Search } from 'lucide-react';
import { useMarketStore } from '../store/useMarketStore';
import type { AssetClass, CreateAssetPayload } from '../types/market';
import { useAppStore } from '../store/useAppStore';
import { normalizeYahooSymbol } from '../services/marketAggregator';
import { Button, Field, Sheet, Spinner, inputClass } from './ui';

interface Props {
  onClose: () => void;
  onAdded?: () => void;
}

const CLASS_LABELS: Record<AssetClass, string> = {
  STOCK: 'Saham',
  CRYPTO: 'Crypto',
  REAL_ESTATE: 'Properti',
  COMMODITY: 'Komoditas',
  MUTUAL_FUND: 'Reksa Dana',
};

const SECTOR_OPTIONS: Record<AssetClass, string[]> = {
  STOCK: ['Financials', 'Technology', 'Telecommunications', 'Consumer', 'Energy', 'Healthcare', 'Other'],
  CRYPTO: ['Layer 1', 'Layer 2', 'DeFi', 'Exchange Token', 'NFT/Gaming', 'Stablecoin', 'Other'],
  REAL_ESTATE: ['Residential', 'Commercial', 'Land', 'Industrial', 'Other'],
  COMMODITY: ['Gold', 'Silver', 'Oil', 'Agricultural', 'Other'],
  MUTUAL_FUND: ['Equity Fund', 'Fixed Income', 'Money Market', 'Balanced Fund', 'Other'],
};

const CRYPTO_EXAMPLES: Array<[string, string]> = [
  ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['BNB', 'BNB'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin'],
];

const STOCK_EXAMPLES: Array<[string, string]> = [
  ['BBCA', 'Bank Central Asia'], ['BBRI', 'Bank Rakyat Indonesia'], ['TLKM', 'Telkom Indonesia'], ['AAPL', 'Apple Inc.'],
];

interface PricePreview {
  name: string;
  price: number;
  currency: string;
  changePercent: number;
  exchange: string;
}

function formatPrice(price: number, currency: string): string {
  const fraction = price >= 100 ? 0 : 2;
  try {
    return new Intl.NumberFormat(currency === 'IDR' ? 'id-ID' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction >= 2 ? 4 : 2,
    }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString()}`;
  }
}

export const AddAssetModal: React.FC<Props> = ({ onClose, onAdded }) => {
  const addAsset = useMarketStore((s) => s.addAsset);
  const setModalOpen = useAppStore((s) => s.setModalOpen);

  React.useEffect(() => {
    setModalOpen(true);
    return () => setModalOpen(false);
  }, [setModalOpen]);

  const [assetClass, setAssetClass] = useState<AssetClass>('STOCK');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [quantity, setQuantity] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [manualValuation, setManualValuation] = useState('');
  const [sector, setSector] = useState('');
  const [currency, setCurrency] = useState('IDR');

  const [preview, setPreview] = useState<PricePreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isLiveClass = assetClass === 'STOCK' || assetClass === 'CRYPTO';
  const needsManual = !isLiveClass;

  const resetForClass = (cls: AssetClass) => {
    setAssetClass(cls);
    setSector('');
    setSymbol('');
    setName('');
    setPreview(null);
    setCheckError('');
    setError('');
    setCurrency('IDR');
  };

  const pickExample = (sym: string, label: string) => {
    setSymbol(sym);
    setName(label);
    setPreview(null);
    setCheckError('');
  };

  const handleCheckPrice = async () => {
    setCheckError('');
    setPreview(null);
    if (!symbol.trim()) {
      setCheckError('Isi simbol terlebih dahulu.');
      return;
    }
    setChecking(true);
    try {
      const source = assetClass === 'CRYPTO' ? 'crypto' : 'yahoo';
      const querySymbol = assetClass === 'STOCK'
        ? normalizeYahooSymbol({ symbol, currency, asset_class: 'STOCK' })
        : symbol.trim().toUpperCase();
      const params = new URLSearchParams({
        source,
        symbol: querySymbol ?? symbol.trim().toUpperCase(),
        currency: assetClass === 'CRYPTO' ? 'IDR' : currency,
      });
      const res = await fetch(`/api/market?${params.toString()}`, { signal: AbortSignal.timeout(12_000) });
      const json = await res.json().catch(() => ({})) as {
        error?: string; message?: string; name?: string; price?: number; currency?: string; changePercent?: number; exchange?: string;
      };
      if (!res.ok || typeof json.price !== 'number') {
        throw new Error(json.message ?? 'Simbol tidak ditemukan.');
      }
      setPreview({
        name: json.name ?? 'Aset',
        price: json.price,
        currency: json.currency ?? 'IDR',
        changePercent: json.changePercent ?? 0,
        exchange: json.exchange ?? '',
      });
      if (!name.trim()) setName(json.name ?? symbol.toUpperCase());
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Gagal mengecek harga.');
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Nama aset wajib diisi.');
    const qty = parseFloat(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return setError('Jumlah harus lebih dari 0.');
    const avg = parseFloat(avgPrice);
    if (!Number.isFinite(avg) || avg <= 0) return setError('Harga rata-rata beli harus lebih dari 0.');
    if (isLiveClass && !symbol.trim()) return setError('Simbol wajib diisi untuk saham atau crypto.');
    if (needsManual && manualValuation) {
      const mv = parseFloat(manualValuation);
      if (!Number.isFinite(mv) || mv < 0) return setError('Nilai saat ini tidak valid.');
    }

    const payload: CreateAssetPayload = {
      name: name.trim(),
      symbol: isLiveClass ? symbol.trim().toUpperCase() : undefined,
      asset_class: assetClass,
      quantity: qty,
      average_buy_price: avg,
      manual_valuation: manualValuation ? parseFloat(manualValuation) : undefined,
      sector: sector || undefined,
      currency,
    };

    setLoading(true);
    const created = await addAsset(payload);
    setLoading(false);

    if (!created) {
      setError('Gagal menyimpan aset. Periksa kembali data kamu.');
      return;
    }
    onAdded?.();
    onClose();
  };

  return (
    <Sheet
      title="Tambah aset"
      subtitle="Portofolio investasi"
      onClose={onClose}
      footer={
        <Button type="submit" form="asset-form" variant="primary" size="lg" className="w-full" disabled={loading}>
          {loading ? 'Menyimpan & sinkron harga…' : 'Simpan aset'}
        </Button>
      }
    >
      <form id="asset-form" onSubmit={handleSubmit} className="space-y-4 pb-2">
        {/* Asset class */}
        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">Jenis aset</p>
          <div className="grid grid-cols-5 gap-1.5 rounded-[14px] bg-surface-2 p-1">
            {(Object.keys(CLASS_LABELS) as AssetClass[]).map((cls) => {
              const active = assetClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => resetForClass(cls)}
                  className={`rounded-[10px] px-1 py-2 text-[12px] font-semibold transition-colors ${
                    active ? 'bg-[#636366] text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  {CLASS_LABELS[cls]}
                </button>
              );
            })}
          </div>
          <p className="mt-2 px-1 text-[12px] text-faint">
            {isLiveClass
              ? 'Harga diperbarui otomatis dari pasar (Yahoo Finance / CoinGecko).'
              : 'Nilai properti, komoditas, dan reksa dana diisi manual.'}
          </p>
        </div>

        {/* Name + symbol */}
        <div className={isLiveClass ? 'grid grid-cols-2 gap-3' : ''}>
          <Field label="Nama aset">
            <input
              className={inputClass}
              placeholder={assetClass === 'REAL_ESTATE' ? 'Contoh: Rumah Kos' : 'Contoh: Bank Central Asia'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {isLiveClass && (
            <Field label="Simbol">
              <input
                className={inputClass + ' uppercase'}
                placeholder={assetClass === 'CRYPTO' ? 'BTC' : 'BBCA'}
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value.toUpperCase());
                  setPreview(null);
                }}
              />
            </Field>
          )}
        </div>

        {isLiveClass && (
          <div>
            <div className="flex flex-wrap gap-1.5">
              {(assetClass === 'CRYPTO' ? CRYPTO_EXAMPLES : STOCK_EXAMPLES).map(([sym, label]) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => pickExample(sym, label)}
                  className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    symbol === sym ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-2.5">
              <Button type="button" size="sm" variant="secondary" onClick={() => void handleCheckPrice()} disabled={checking || !symbol.trim()}>
                {checking ? <Spinner /> : <Search size={14} />} Cek harga
              </Button>
              {checkError && <span className="text-[12px] text-negative">{checkError}</span>}
            </div>

            {preview && (
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[14px] bg-surface-2 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">{preview.name}</p>
                  <p className="text-[11px] text-faint">
                    {preview.exchange || (assetClass === 'CRYPTO' ? 'Crypto' : 'Pasar')} · {preview.currency}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[14px] font-semibold text-ink tabular">{formatPrice(preview.price, preview.currency)}</p>
                  <p className={`text-[11px] font-medium tabular ${preview.changePercent >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {preview.changePercent >= 0 ? '+' : ''}{preview.changePercent.toFixed(2)}% hari ini
                  </p>
                </div>
              </div>
            )}
            {assetClass === 'STOCK' && (
              <p className="mt-2 px-1 text-[11px] text-faint">
                Saham IDX cukup tulis kodenya (BBCA) — otomatis menjadi BBCA.JK. Saham AS tulis langsung (AAPL).
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Jumlah unit">
            <input
              className={inputClass + ' tabular'}
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder={assetClass === 'CRYPTO' ? '0.05' : '100'}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          <Field label="Harga rata-rata beli (IDR)">
            <input
              className={inputClass + ' tabular'}
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder="Contoh: 8200"
              value={avgPrice}
              onChange={(e) => setAvgPrice(e.target.value)}
            />
          </Field>
        </div>

        {needsManual && (
          <Field label="Nilai saat ini (IDR)" hint="opsional — default memakai harga beli">
            <input
              className={inputClass + ' tabular'}
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              placeholder="Contoh: 550000000"
              value={manualValuation}
              onChange={(e) => setManualValuation(e.target.value)}
            />
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Sektor">
            <select className={inputClass + ' appearance-none'} value={sector} onChange={(e) => setSector(e.target.value)}>
              <option value="">Pilih sektor…</option>
              {SECTOR_OPTIONS[assetClass].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Mata uang">
            <select className={inputClass + ' appearance-none'} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="IDR">IDR</option>
              <option value="USD">USD</option>
            </select>
          </Field>
        </div>

        {preview && isLiveClass && (
          <div className="flex items-start gap-2.5 rounded-[14px] bg-positive/10 px-3.5 py-2.5 text-[12px] font-medium text-positive">
            <CheckCircle2 size={15} className="mt-0.5 flex-shrink-0" />
            Harga live ditemukan. Setelah disimpan, portofolio akan memakai harga pasar {formatPrice(preview.price, preview.currency)} per unit.
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-[14px] bg-negative/12 px-3.5 py-3 text-[13px] font-medium text-negative">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <p className="px-1 text-[11px] leading-relaxed text-faint">
          Kategori: {CLASS_LABELS[assetClass]}. Harga saham AS dikonversi ke IDR memakai kurs acuan; crypto memakai harga IDR dari CoinGecko.
        </p>
      </form>
    </Sheet>
  );
};
