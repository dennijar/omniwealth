// ============================================================
// OmniWealth – Market Data Aggregation Engine
// Simulates the backend /api/market-data/sync route logic
// running entirely client-side (Vite SPA architecture).
//
// Pipeline:
//   1. Separate assets by class
//   2. Fetch live prices (STOCK → /api/market serverless proxy,
//      CRYPTO → CoinGecko public API)
//   3. REAL_ESTATE → strict manual_valuation
//   4. Build enriched asset with Decimal.js precision
//   5. Graceful fallback to avg_buy_price on API failure
// ============================================================

import Decimal from 'decimal.js';
import { USD_TO_IDR_FALLBACK } from './api';
import type {
  Asset,
  AssetClass,
  EnrichedAsset,
  AssetStatus,
  MarketSyncResponse,
} from '../types/market';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

interface MarketApiQuote {
  symbol?: string;
  price?: number;
  currency?: string;
  error?: string;
}

/**
 * Normalise a user-entered ticker for Yahoo Finance.
 *   BBCA (IDR)  → BBCA.JK
 *   bbca.jk     → BBCA.JK
 *   AAPL / ^JKSE / GC=F / IDR=X are kept as-is
 */
export function normalizeYahooSymbol(asset: Pick<Asset, 'symbol' | 'currency' | 'asset_class'>): string | null {
  const raw = asset.symbol?.trim().toUpperCase();
  if (!raw) return null;
  if (/[.=^]/.test(raw) || raw.includes('-')) return raw;
  if (asset.currency === 'IDR' && asset.asset_class === 'STOCK') return `${raw}.JK`;
  return raw;
}

// ── USD → IDR Decimal-precise converter ──────────────────────
function usdToIdr(usdPrice: number, rate: number = USD_TO_IDR_FALLBACK): Decimal {
  return new Decimal(usdPrice).times(new Decimal(rate));
}

// ── Build EnrichedAsset from a resolved live price ───────────
function buildEnrichedAsset(
  asset: Asset,
  livePriceIdr: Decimal,
  source: AssetStatus,
): EnrichedAsset {
  const qty       = new Decimal(asset.quantity);
  const avgBuy    = new Decimal(asset.average_buy_price);
  const curVal    = livePriceIdr.times(qty);
  const capital   = avgBuy.times(qty);
  const pnl       = curVal.minus(capital);
  const returnPct = capital.isZero()
    ? new Decimal(0)
    : pnl.dividedBy(capital).times(100);

  return {
    ...asset,
    live_price:             livePriceIdr.toFixed(2),
    current_value:          curVal.toFixed(2),
    total_capital:          capital.toFixed(2),
    floating_pnl_nominal:   pnl.toFixed(2),
    return_percentage:      returnPct.toDecimalPlaces(4).toFixed(4),
    price_source:           source,
    last_updated:           asset.lastSyncedAt ?? new Date().toISOString(),
    // Convenience numerics
    live_price_num:         livePriceIdr.toNumber(),
    current_value_num:      curVal.toNumber(),
    total_capital_num:      capital.toNumber(),
    floating_pnl_num:       pnl.toNumber(),
    return_pct_num:         returnPct.toDecimalPlaces(2).toNumber(),
  };
}

// ── CRYPTO: Fetch via same-origin /api/market (CoinGecko → Yahoo fallback) ──
async function fetchCryptoPrices(
  assets: Asset[],
): Promise<Map<string, { priceIdr: Decimal; source: AssetStatus }>> {
  const result = new Map<string, { priceIdr: Decimal; source: AssetStatus }>();

  const withSymbol = assets.filter((a) => Boolean(a.symbol?.trim()));
  if (withSymbol.length === 0) return result;

  await Promise.allSettled(
    withSymbol.map(async (asset) => {
      try {
        const symbol = asset.symbol!.trim().toUpperCase();
        const params = new URLSearchParams({ source: 'crypto', symbol, currency: 'IDR' });
        const res = await fetch(`/api/market?${params.toString()}`, {
          signal: AbortSignal.timeout(10_000),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`market API HTTP ${res.status}`);
        const json = await res.json() as MarketApiQuote;
        if (typeof json.price !== 'number' || !Number.isFinite(json.price) || json.price <= 0) {
          throw new Error('No price in response');
        }
        const priceIdr = (json.currency ?? 'IDR').toUpperCase() === 'IDR'
          ? new Decimal(json.price)
          : usdToIdr(json.price);
        result.set(asset.id, { priceIdr, source: 'live' });
      } catch {
        // Leave entry absent → main loop falls back to cached price
      }
    }),
  );

  return result;
}

// ── STOCK: Fetch via same-origin /api/market (Yahoo Finance proxy) ─────────
async function fetchStockPrices(
  assets: Asset[],
): Promise<Map<string, { priceIdr: Decimal; source: AssetStatus }>> {
  const result = new Map<string, { priceIdr: Decimal; source: AssetStatus }>();

  await Promise.allSettled(
    assets.map(async (asset) => {
      const symbol = normalizeYahooSymbol(asset);
      if (!symbol) return;
      try {
        const params = new URLSearchParams({ source: 'yahoo', symbol });
        const res = await fetch(`/api/market?${params.toString()}`, {
          signal: AbortSignal.timeout(10_000),
          headers: { Accept: 'application/json' },
        });

        if (!res.ok) throw new Error(`Yahoo proxy HTTP ${res.status}`);

        const json = await res.json() as MarketApiQuote;
        const rawPrice = json.price;
        if (typeof rawPrice !== 'number' || !Number.isFinite(rawPrice)) {
          throw new Error('No price in response');
        }

        const currency = (json.currency ?? asset.currency ?? 'IDR').toUpperCase();
        const priceIdr = currency === 'IDR'
          ? new Decimal(rawPrice)
          : usdToIdr(rawPrice);

        result.set(asset.id, { priceIdr, source: 'live' });
      } catch {
        // Leave entry absent → main loop falls back to cache
      }
    }),
  );

  return result;
}


// ── MAIN AGGREGATION ENGINE ───────────────────────────────────
export async function aggregateMarketData(
  assets: Asset[],
): Promise<MarketSyncResponse> {
  const errors: string[]       = [];
  const enrichedAssets: EnrichedAsset[] = [];
  const updatedAssets: Asset[] = [];

  // Partition by class
  const byClass = assets.reduce<Record<AssetClass, Asset[]>>(
    (acc, a) => {
      (acc[a.asset_class] = acc[a.asset_class] ?? []).push(a);
      return acc;
    },
    {} as Record<AssetClass, Asset[]>,
  );

  // Filter out manual overrides before fetching
  const isManual = (a: Asset) => a.priceSource === 'manual';
  
  const cryptoAssets    = (byClass['CRYPTO']      ?? []).filter(a => !isManual(a));
  const stockAssets     = (byClass['STOCK']       ?? []).filter(a => !isManual(a));
  
  const manualAssets    = assets.filter(isManual).concat(
    (byClass['REAL_ESTATE']  ?? []).filter(a => !isManual(a)),
    (byClass['COMMODITY']    ?? []).filter(a => !isManual(a)),
    (byClass['MUTUAL_FUND']  ?? []).filter(a => !isManual(a)),
  );

  // ── Fire external fetches in parallel ──────────────────────
  const [cryptoPrices, stockPrices] = await Promise.all([
    fetchCryptoPrices(cryptoAssets),
    fetchStockPrices(stockAssets),
  ]);

  const nowIso = new Date().toISOString();

  // ── Process CRYPTO ─────────────────────────────────────────
  for (const asset of cryptoAssets) {
    const fetched = cryptoPrices.get(asset.id);
    if (fetched) {
      const liveNum = fetched.priceIdr.toNumber();
      const updated: Asset = { ...asset, livePrice: liveNum, priceSource: 'live', lastSyncedAt: nowIso };
      updatedAssets.push(updated);
      enrichedAssets.push(buildEnrichedAsset(updated, fetched.priceIdr, 'live'));
    } else {
      errors.push(`CRYPTO fallback for ${asset.symbol ?? asset.name}`);
      const updated: Asset = { ...asset, priceSource: 'cached' }; // Keep existing livePrice, keep old lastSyncedAt
      updatedAssets.push(updated);
      enrichedAssets.push(buildEnrichedAsset(updated, new Decimal(updated.livePrice || 0), 'cached'));
    }
  }

  // ── Process STOCK ──────────────────────────────────────────
  for (const asset of stockAssets) {
    const fetched = stockPrices.get(asset.id);
    if (fetched) {
      const liveNum = fetched.priceIdr.toNumber();
      const updated: Asset = { ...asset, livePrice: liveNum, priceSource: 'live', lastSyncedAt: nowIso };
      updatedAssets.push(updated);
      enrichedAssets.push(buildEnrichedAsset(updated, fetched.priceIdr, 'live'));
    } else {
      errors.push(`STOCK fallback for ${asset.symbol ?? asset.name}`);
      const updated: Asset = { ...asset, priceSource: 'cached' }; // Keep existing livePrice, keep old lastSyncedAt
      updatedAssets.push(updated);
      enrichedAssets.push(buildEnrichedAsset(updated, new Decimal(updated.livePrice || 0), 'cached'));
    }
  }

  // ── Process MANUAL / STATIC assets ─────────────────────────
  for (const asset of manualAssets) {
    // If it explicitly is marked manual or has manual_valuation, use it. Otherwise livePrice.
    const valuation = asset.manual_valuation
      ? new Decimal(asset.manual_valuation)
      : new Decimal(asset.livePrice || asset.average_buy_price);
      
    const updated: Asset = { ...asset, livePrice: valuation.toNumber(), priceSource: 'manual' };
    
    // De-duplicate in case manualAssets overlap (they shouldn't if filtered correctly, but just in case)
    if (!updatedAssets.find(a => a.id === updated.id)) {
      updatedAssets.push(updated);
      enrichedAssets.push(buildEnrichedAsset(updated, valuation, 'manual'));
    }
  }

  return {
    assets: updatedAssets,
    enrichedAssets,
    syncedAt: nowIso,
    errors,
    totalAssets: enrichedAssets.length,
  };
}
