import type { VercelRequest, VercelResponse } from '@vercel/node';

type MarketSource = 'yahoo' | 'crypto' | 'finnhub' | 'binance';

interface Quote {
  symbol: string;
  /** The symbol exactly as requested by the caller (for reliable client lookup). */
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

interface YahooMeta {
  currency?: string;
  symbol?: string;
  shortName?: string;
  longName?: string;
  exchangeName?: string;
  fullExchangeName?: string;
  regularMarketPrice?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  regularMarketPreviousClose?: number;
  previousClose?: number;
  chartPreviousClose?: number;
  regularMarketTime?: number;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{ meta?: YahooMeta }>;
    error?: unknown;
  };
}

const SYMBOL_RE = /^[A-Za-z0-9.^=_-]{1,20}$/;
const MAX_BATCH = 20;
const CACHE_TTL_MS = 20_000;
const YAHOO_HEADERS = {
  'user-agent': 'Mozilla/5.0 (compatible; OmniWealth/1.0)',
  accept: 'application/json',
};

const quoteCache = new Map<string, { expires: number; quote: Quote | null }>();
const batchCache = new Map<string, { expires: number; quotes: Quote[] }>();

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function normalizeSource(source: unknown): MarketSource {
  const raw = typeof source === 'string' ? source.toLowerCase() : '';
  if (raw === 'crypto' || raw === 'coingecko') return 'crypto';
  if (raw === 'finnhub') return 'finnhub';
  if (raw === 'binance') return 'binance';
  return 'yahoo';
}

async function cachedQuote(key: string, loader: () => Promise<Quote | null>): Promise<Quote | null> {
  const hit = quoteCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.quote;
  const quote = await loader();
  if (quote) quoteCache.set(key, { expires: Date.now() + CACHE_TTL_MS, quote });
  return quote;
}

// ── Yahoo Finance (stocks, indices, FX, futures, crypto fallback) ────────────

async function fetchYahooQuoteUncached(symbol: string): Promise<Quote | null> {
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
      const response = await fetch(url, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) continue;

      const json = await response.json() as YahooChartResponse;
      const meta = json.chart?.result?.[0]?.meta;
      if (!meta) continue;

      const price =
        num(meta.regularMarketPrice) ??
        num(meta.previousClose) ??
        num(meta.chartPreviousClose);
      if (price == null) continue;

      const previousClose =
        num(meta.regularMarketPreviousClose) ??
        num(meta.previousClose) ??
        num(meta.chartPreviousClose);
      const change = num(meta.regularMarketChange) ?? (previousClose != null ? price - previousClose : 0);
      const changePercent =
        num(meta.regularMarketChangePercent) ??
        (previousClose ? (change / previousClose) * 100 : 0);

      return {
        symbol: meta.symbol ?? symbol.toUpperCase(),
        requestedSymbol: symbol.toUpperCase(),
        name: meta.shortName ?? meta.longName ?? meta.symbol ?? symbol.toUpperCase(),
        price,
        previousClose,
        change: round(change, 4),
        changePercent: round(changePercent, 2),
        currency: (meta.currency ?? 'USD').toUpperCase(),
        exchange: meta.fullExchangeName ?? meta.exchangeName ?? '',
        timestamp: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
        source: 'yahoo',
      };
    } catch {
      // try the next Yahoo host
    }
  }
  return null;
}

function fetchYahooQuote(symbol: string): Promise<Quote | null> {
  return cachedQuote(`yahoo:${symbol.toUpperCase()}`, () => fetchYahooQuoteUncached(symbol));
}

// ── Crypto via CoinGecko (fallback: Yahoo SYMBOL-USD) ────────────────────────

const CRYPTO_MAP: Record<string, { id: string; name: string }> = {
  BTC: { id: 'bitcoin', name: 'Bitcoin' },
  ETH: { id: 'ethereum', name: 'Ethereum' },
  BNB: { id: 'binancecoin', name: 'BNB' },
  SOL: { id: 'solana', name: 'Solana' },
  ADA: { id: 'cardano', name: 'Cardano' },
  DOGE: { id: 'dogecoin', name: 'Dogecoin' },
  XRP: { id: 'ripple', name: 'XRP' },
  LINK: { id: 'chainlink', name: 'Chainlink' },
  DOT: { id: 'polkadot', name: 'Polkadot' },
  AVAX: { id: 'avalanche-2', name: 'Avalanche' },
  MATIC: { id: 'matic-network', name: 'Polygon' },
  POL: { id: 'polygon-ecosystem-token', name: 'Polygon' },
  UNI: { id: 'uniswap', name: 'Uniswap' },
  LTC: { id: 'litecoin', name: 'Litecoin' },
  ATOM: { id: 'cosmos', name: 'Cosmos' },
  TRX: { id: 'tron', name: 'TRON' },
  TON: { id: 'the-open-network', name: 'Toncoin' },
  SHIB: { id: 'shiba-inu', name: 'Shiba Inu' },
  PEPE: { id: 'pepe', name: 'Pepe' },
  USDT: { id: 'tether', name: 'Tether' },
  USDC: { id: 'usd-coin', name: 'USD Coin' },
};

interface CoinGeckoPrice {
  usd?: number;
  idr?: number;
  usd_24h_change?: number;
  idr_24h_change?: number;
  last_updated_at?: number;
}

function toCryptoQuote(
  symbol: string,
  price: number,
  changePercent: number,
  currency: 'USD' | 'IDR',
  timestamp: number,
): Quote {
  const pct = Number.isFinite(changePercent) ? changePercent : 0;
  const previousClose = pct === -100 ? null : price / (1 + pct / 100);
  return {
    symbol,
    requestedSymbol: symbol,
    name: CRYPTO_MAP[symbol]?.name ?? symbol,
    price,
    previousClose: previousClose != null ? round(previousClose, 8) : null,
    change: previousClose != null ? round(price - previousClose, 8) : 0,
    changePercent: round(pct, 2),
    currency,
    exchange: 'Crypto',
    timestamp,
    source: 'coingecko',
  };
}

async function fetchCryptoFallback(symbol: string, currency: 'USD' | 'IDR'): Promise<Quote | null> {
  const yahoo = await fetchYahooQuote(`${symbol}-USD`);
  if (!yahoo) return null;
  if (currency === 'USD') {
    return {
      ...yahoo,
      requestedSymbol: symbol,
      symbol,
      name: CRYPTO_MAP[symbol]?.name ?? yahoo.name,
      exchange: 'Crypto',
    };
  }
  const fx = await fetchYahooQuote('IDR=X');
  if (!fx) return null;
  return toCryptoQuote(symbol, yahoo.price * fx.price, yahoo.changePercent, 'IDR', yahoo.timestamp);
}

async function fetchCryptoQuotes(symbols: string[], currency: 'USD' | 'IDR'): Promise<Quote[]> {
  const unique = [...new Set(symbols.map((s) => s.toUpperCase()))];
  const key = `crypto:${currency}:${[...unique].sort().join(',')}`;
  const hit = batchCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.quotes;

  const wanted = unique.flatMap((symbol) => {
    const entry = CRYPTO_MAP[symbol];
    return entry ? [{ symbol, entry }] : [];
  });
  const quotes: Quote[] = [];

  if (wanted.length > 0) {
    try {
      const url = new URL('https://api.coingecko.com/api/v3/simple/price');
      url.searchParams.set('ids', wanted.map((w) => w.entry.id).join(','));
      url.searchParams.set('vs_currencies', 'usd,idr');
      url.searchParams.set('include_24hr_change', 'true');
      url.searchParams.set('include_last_updated_at', 'true');

      const response = await fetch(url, {
        headers: { accept: 'application/json', 'user-agent': YAHOO_HEADERS['user-agent'] },
        signal: AbortSignal.timeout(9_000),
      });
      if (response.ok) {
        const data = await response.json() as Record<string, CoinGeckoPrice>;
        for (const { symbol, entry } of wanted) {
          const row = data[entry.id];
          if (!row) continue;
          const price = currency === 'IDR' ? row.idr : row.usd;
          if (typeof price !== 'number' || !Number.isFinite(price)) continue;
          const pct = currency === 'IDR' ? row.idr_24h_change : row.usd_24h_change;
          quotes.push(toCryptoQuote(
            symbol,
            price,
            typeof pct === 'number' ? pct : 0,
            currency,
            row.last_updated_at ? row.last_updated_at * 1000 : Date.now(),
          ));
        }
      }
    } catch {
      // fall through to Yahoo fallback below
    }
  }

  // Fill any missing symbols (or unknown CoinGecko ids) through Yahoo SYMBOL-USD.
  const have = new Set(quotes.map((q) => q.symbol));
  const missing = unique.filter((s) => !have.has(s));
  const fallbacks = await Promise.all(missing.map((s) => fetchCryptoFallback(s, currency)));
  for (const q of fallbacks) if (q) quotes.push(q);

  if (quotes.length > 0) batchCache.set(key, { expires: Date.now() + CACHE_TTL_MS, quotes });
  return quotes;
}

// ── Single-symbol legacy adapters (finnhub / binance) ───────────────────────

async function fetchFinnhubQuote(symbol: string, apiKey: string): Promise<Quote | null> {
  const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol.toUpperCase())}&token=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) return null;
  const data = await response.json() as { c?: number; d?: number; dp?: number; pc?: number; t?: number };
  if (!data.c) return null;
  return {
    symbol: symbol.toUpperCase(),
    requestedSymbol: symbol.toUpperCase(),
    name: symbol.toUpperCase(),
    price: data.c,
    previousClose: data.pc ?? null,
    change: data.d ?? 0,
    changePercent: round(data.dp ?? 0, 2),
    currency: 'USD',
    exchange: 'US',
    timestamp: data.t ? data.t * 1000 : Date.now(),
    source: 'finnhub',
  };
}

async function fetchBinanceQuote(symbol: string): Promise<Quote | null> {
  const normalized = symbol.toUpperCase().endsWith('USDT') ? symbol.toUpperCase() : `${symbol.toUpperCase()}USDT`;
  const response = await fetch(
    `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(normalized)}`,
    { signal: AbortSignal.timeout(8_000) },
  );
  if (!response.ok) return null;
  const data = await response.json() as { lastPrice?: string; priceChange?: string; priceChangePercent?: string; prevClosePrice?: string };
  const price = Number(data.lastPrice);
  if (!Number.isFinite(price)) return null;
  return {
    symbol: normalized,
    requestedSymbol: symbol.toUpperCase(),
    name: normalized,
    price,
    previousClose: data.prevClosePrice ? Number(data.prevClosePrice) : null,
    change: Number(data.priceChange ?? 0),
    changePercent: round(Number(data.priceChangePercent ?? 0), 2),
    currency: 'USDT',
    exchange: 'Binance',
    timestamp: Date.now(),
    source: 'binance',
  };
}

// ── Handler ───────────────────────────────────────────────────────────────────

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readList(query: VercelRequest['query'], key: string): string[] {
  const raw = query[key];
  const value = Array.isArray(raw) ? raw.join(',') : readString(raw);
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Only GET requests are supported' });
  }

  const source = normalizeSource(request.query.source);
  const currencyRaw = readString(request.query.currency).toUpperCase();
  const currency: 'USD' | 'IDR' = currencyRaw === 'IDR' ? 'IDR' : 'USD';
  const batchList = readList(request.query, 'symbols');
  const singleSymbol = readString(request.query.symbol).trim();
  const symbols = batchList.length > 0 ? batchList : singleSymbol ? [singleSymbol] : [];
  const isBatch = batchList.length > 0 || symbols.length > 1;

  if (symbols.length === 0) {
    return response.status(400).json({
      error: 'INVALID_PARAMETER',
      message: 'symbol atau symbols query parameter wajib diisi.',
    });
  }
  if (symbols.length > MAX_BATCH) {
    return response.status(400).json({
      error: 'TOO_MANY_SYMBOLS',
      message: `Maksimal ${MAX_BATCH} simbol per permintaan.`,
    });
  }
  const invalid = symbols.find((s) => !SYMBOL_RE.test(s));
  if (invalid) {
    return response.status(400).json({
      error: 'INVALID_PARAMETER',
      message: `Simbol tidak valid: ${invalid}`,
    });
  }

  try {
    if (source === 'crypto') {
      const quotes = await fetchCryptoQuotes(symbols, currency);
      if (quotes.length === 0) {
        return response.status(502).json({ error: 'UPSTREAM_UNAVAILABLE', message: 'Data crypto tidak tersedia saat ini.' });
      }
      response.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40');
      return isBatch
        ? response.status(200).json({ quotes, failed: symbols.filter((s) => !quotes.some((q) => q.symbol === s.toUpperCase())) })
        : response.status(200).json(quotes[0]);
    }

    if (source === 'finnhub') {
      const finnhubKey = process.env.FINNHUB_API_KEY;
      if (!finnhubKey) {
        return response.status(503).json({ error: 'CONFIGURATION_ERROR', message: 'FINNHUB_API_KEY belum dikonfigurasi.' });
      }
      const quotes = await Promise.all(symbols.map((s) => fetchFinnhubQuote(s, finnhubKey)));
      const found = quotes.filter((q): q is Quote => q !== null);
      if (found.length === 0) return response.status(404).json({ error: 'SYMBOL_NOT_FOUND', message: 'Simbol tidak ditemukan.' });
      response.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40');
      return isBatch ? response.status(200).json({ quotes: found, failed: symbols.filter((s) => !found.some((q) => q.symbol === s.toUpperCase())) }) : response.status(200).json(found[0]);
    }

    if (source === 'binance') {
      const quotes = await Promise.all(symbols.map(async (s) => {
        try { return await fetchBinanceQuote(s); } catch { return null; }
      }));
      const found = quotes.filter((q): q is Quote => q !== null);
      if (found.length === 0) return response.status(502).json({ error: 'UPSTREAM_UNAVAILABLE', message: 'Binance tidak dapat dihubungi.' });
      response.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40');
      return isBatch ? response.status(200).json({ quotes: found, failed: symbols.filter((s) => !found.some((q) => q.symbol.toUpperCase() === s.toUpperCase().replace(/USDT$/, '') || q.symbol === s.toUpperCase())) }) : response.status(200).json(found[0]);
    }

    // Default: Yahoo Finance (stocks, indices, FX, futures).
    const quotes = await Promise.all(symbols.map((s) => fetchYahooQuote(s)));
    const found = quotes.filter((q): q is Quote => q !== null);
    if (found.length === 0) {
      return response.status(404).json({ error: 'SYMBOL_NOT_FOUND', message: `Simbol ${symbols.join(', ')} tidak ditemukan di Yahoo Finance.` });
    }
    response.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40');
    if (isBatch) {
      return response.status(200).json({
        quotes: found,
        failed: symbols.filter((s) => !found.some((q) => q.symbol.toUpperCase() === s.toUpperCase())),
      });
    }
    return response.status(200).json(found[0]);
  } catch (error) {
    console.error('[market] request failed:', error instanceof Error ? error.message : error);
    return response.status(502).json({
      error: 'UPSTREAM_UNAVAILABLE',
      message: 'Gagal mengambil data pasar. Coba lagi beberapa saat.',
    });
  }
}
