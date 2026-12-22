import { useCallback, useEffect, useMemo, useState } from 'react';

export interface MarketQuote {
  symbol: string;
  requestedSymbol: string;
  name: string;
  price: number;
  previousClose: number | null;
  change: number;
  changePercent: number;
  currency: string;
  exchange: string;
  timestamp: number;
  source: 'yahoo' | 'coingecko' | 'finnhub' | 'binance';
}

interface QuotesResponse {
  quotes?: MarketQuote[];
  failed?: string[];
  error?: string;
  message?: string;
}

/**
 * Polls /api/market for a batch of symbols (crypto or Yahoo Finance).
 * Refreshes every `refreshMs` while the tab is visible and exposes a manual
 * `refresh()` that keeps showing the previous quotes until new ones arrive.
 */
export function useMarketQuotes(
  source: 'crypto' | 'yahoo',
  symbols: readonly string[],
  options: { currency?: 'USD' | 'IDR'; refreshMs?: number } = {},
) {
  const { currency, refreshMs = 30_000 } = options;
  const key = useMemo(() => symbols.join(','), [symbols]);
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!key) {
      setQuotes({});
      setIsLoading(false);
      return;
    }
    let alive = true;

    const load = async (silent: boolean) => {
      if (!silent) setIsLoading(true);
      try {
        const params = new URLSearchParams({ source, symbols: key });
        if (currency) params.set('currency', currency);
        const response = await fetch(`/api/market?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(25_000),
        });
        const payload = await response.json().catch(() => ({})) as QuotesResponse;
        if (!response.ok || !Array.isArray(payload.quotes)) {
          throw new Error(payload.message ?? `Data pasar tidak tersedia (HTTP ${response.status}).`);
        }
        if (!alive) return;
        const map: Record<string, MarketQuote> = {};
        for (const quote of payload.quotes) {
          map[(quote.requestedSymbol || quote.symbol).toUpperCase()] = quote;
        }
        setQuotes(map);
        setLastUpdated(Date.now());
        setError(payload.failed && payload.failed.length > 0
          ? `${payload.failed.length} simbol tidak tersedia: ${payload.failed.join(', ')}`
          : null);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data pasar.');
      } finally {
        if (alive) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    void load(tick > 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, refreshMs);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [source, key, currency, refreshMs, tick]);

  return { quotes, isLoading, isRefreshing, error, lastUpdated, refresh };
}
