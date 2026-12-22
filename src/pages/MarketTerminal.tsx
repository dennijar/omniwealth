import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { MarketNews } from '../components/MarketNews';
import { Card, IconButton, PageHeader, SegmentedControl, Skeleton } from '../components/ui';
import { useMarketQuotes, type MarketQuote } from '../hooks/useMarketQuotes';
import { formatNativePrice } from '../hooks/useMoney';

type TabId = 'news' | 'crypto' | 'stocks' | 'fx';

type Instrument = { symbol: string; code: string; name: string };

const CRYPTO: Instrument[] = [
  { symbol: 'BTC', code: 'BTC', name: 'Bitcoin' },
  { symbol: 'ETH', code: 'ETH', name: 'Ethereum' },
  { symbol: 'BNB', code: 'BNB', name: 'BNB' },
  { symbol: 'SOL', code: 'SOL', name: 'Solana' },
  { symbol: 'XRP', code: 'XRP', name: 'XRP' },
  { symbol: 'DOGE', code: 'DOGE', name: 'Dogecoin' },
];

const IDX: Instrument[] = [
  { symbol: 'BBCA.JK', code: 'BBCA', name: 'Bank Central Asia' },
  { symbol: 'BBRI.JK', code: 'BBRI', name: 'Bank Rakyat Indonesia' },
  { symbol: 'BMRI.JK', code: 'BMRI', name: 'Bank Mandiri' },
  { symbol: 'TLKM.JK', code: 'TLKM', name: 'Telkom Indonesia' },
  { symbol: 'ASII.JK', code: 'ASII', name: 'Astra International' },
  { symbol: 'AMMN.JK', code: 'AMMN', name: 'Amman Mineral' },
  { symbol: 'BRPT.JK', code: 'BRPT', name: 'Barito Pacific' },
  { symbol: 'UNTR.JK', code: 'UNTR', name: 'United Tractors' },
  { symbol: 'GOTO.JK', code: 'GOTO', name: 'GoTo Gojek Tokopedia' },
  { symbol: 'ANTM.JK', code: 'ANTM', name: 'Aneka Tambang' },
];

const US: Instrument[] = [
  { symbol: 'AAPL', code: 'AAPL', name: 'Apple' },
  { symbol: 'MSFT', code: 'MSFT', name: 'Microsoft' },
  { symbol: 'NVDA', code: 'NVDA', name: 'NVIDIA' },
  { symbol: 'GOOGL', code: 'GOOGL', name: 'Alphabet' },
  { symbol: 'AMZN', code: 'AMZN', name: 'Amazon' },
  { symbol: 'TSLA', code: 'TSLA', name: 'Tesla' },
  { symbol: 'META', code: 'META', name: 'Meta Platforms' },
  { symbol: 'COIN', code: 'COIN', name: 'Coinbase' },
];

const FX: Instrument[] = [
  { symbol: 'GC=F', code: 'XAU/USD', name: 'Emas spot' },
  { symbol: 'SI=F', code: 'XAG/USD', name: 'Perak spot' },
  { symbol: 'CL=F', code: 'WTI', name: 'Minyak mentah' },
  { symbol: 'NG=F', code: 'NATGAS', name: 'Gas alam' },
  { symbol: 'HG=F', code: 'COPPER', name: 'Tembaga' },
  { symbol: 'IDR=X', code: 'USD/IDR', name: 'Dolar AS / Rupiah' },
  { symbol: 'EURUSD=X', code: 'EUR/USD', name: 'Euro / Dolar AS' },
  { symbol: 'GBPUSD=X', code: 'GBP/USD', name: 'Pound / Dolar AS' },
  { symbol: 'JPY=X', code: 'USD/JPY', name: 'Dolar AS / Yen' },
];

const CRYPTO_SYMBOLS = CRYPTO.map((i) => i.symbol);
const IDX_SYMBOLS = [...IDX.map((i) => i.symbol), '^JKSE'];
const US_SYMBOLS = US.map((i) => i.symbol);
const FX_SYMBOLS = FX.map((i) => i.symbol);
const WATCH_KEY = 'omniwealth-watchlist';

const MONOGRAM_COLORS = ['#0A84FF', '#5E5CE6', '#FF9F0A', '#30D158', '#BF5AF2', '#FF375F', '#64D2FF', '#FFD60A'];

function loadWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCH_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function ChangeText({ quote }: { quote?: MarketQuote }) {
  if (!quote) return <span className="text-[13px] text-faint tabular">—</span>;
  const up = quote.changePercent > 0;
  const down = quote.changePercent < 0;
  return (
    <span className={`inline-flex min-w-[72px] items-center justify-center rounded-full px-2.5 py-1 text-[12px] font-semibold tabular ${
      up ? 'bg-positive/12 text-positive' : down ? 'bg-negative/12 text-negative' : 'bg-surface-2 text-muted'
    }`}>
      {up ? '+' : down ? '−' : ''}{Math.abs(quote.changePercent).toFixed(2)}%
    </span>
  );
}

function instrumentColor(symbol: string): string {
  let hash = 0;
  for (let i = 0; i < symbol.length; i += 1) hash = (hash * 31 + symbol.charCodeAt(i)) >>> 0;
  return MONOGRAM_COLORS[hash % MONOGRAM_COLORS.length];
}

function QuoteList({
  title,
  instruments,
  quotes,
  watchlist,
  onToggleWatch,
  showWatchFilter,
  onlyWatch,
}: {
  title: string;
  instruments: Instrument[];
  quotes: Record<string, MarketQuote>;
  watchlist: string[];
  onToggleWatch: (symbol: string) => void;
  showWatchFilter: boolean;
  onlyWatch: boolean;
}) {
  const rows = showWatchFilter && onlyWatch
    ? instruments.filter((item) => watchlist.includes(item.symbol.toUpperCase()))
    : instruments;
  const loadedCount = instruments.filter((item) => quotes[item.symbol.toUpperCase()]).length;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        <span className="text-[12px] text-faint">{loadedCount}/{instruments.length} live</span>
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-5 py-8 text-center text-[13px] text-muted">
            Belum ada instrumen favorit di bagian ini. Ketuk ikon bintang untuk menyimpan.
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {rows.map((item) => {
              const key = item.symbol.toUpperCase();
              const quote = quotes[key];
              const starred = watchlist.includes(key);
              const monogram = item.code.replace(/[^A-Z0-9]/g, '').slice(0, 4);
              return (
                <li key={item.symbol} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                  <button
                    type="button"
                    onClick={() => onToggleWatch(item.symbol)}
                    aria-label={starred ? `Hapus ${item.code} dari favorit` : `Tambah ${item.code} ke favorit`}
                    aria-pressed={starred}
                    className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors ${
                      starred ? 'text-gold' : 'text-faint hover:bg-surface-2 hover:text-muted'
                    }`}
                  >
                    <Star size={16} fill={starred ? 'currentColor' : 'none'} />
                  </button>

                  <span
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] text-[11px] font-bold text-white"
                    style={{ backgroundColor: instrumentColor(item.symbol) }}
                  >
                    {monogram}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-ink">{item.code}</p>
                    <p className="truncate text-[12px] text-faint">
                      {quote?.name && quote.name.length <= 34 ? quote.name : item.name}
                      {quote?.exchange ? ` · ${quote.exchange}` : ''}
                    </p>
                  </div>

                  <div className="flex-shrink-0 text-right">
                    <p className="text-[15px] font-semibold text-ink tabular">
                      {quote ? formatNativePrice(quote.price, quote.currency) : '—'}
                    </p>
                    <div className="mt-0.5 flex justify-end">
                      <ChangeText quote={quote} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}

export function MarketTerminal() {
  const [tab, setTab] = useState<TabId>('news');
  const [watchlist, setWatchlist] = useState<string[]>(loadWatchlist);
  const [onlyWatch, setOnlyWatch] = useState(false);

  const crypto = useMarketQuotes('crypto', CRYPTO_SYMBOLS, { currency: 'USD' });
  const idx = useMarketQuotes('yahoo', IDX_SYMBOLS);
  const us = useMarketQuotes('yahoo', US_SYMBOLS);
  const fx = useMarketQuotes('yahoo', FX_SYMBOLS);

  useEffect(() => {
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(watchlist)); } catch { /* storage unavailable */ }
  }, [watchlist]);

  const toggleWatch = (symbol: string) => {
    const key = symbol.toUpperCase();
    setWatchlist((prev) => (prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]));
  };

  const refreshing = crypto.isRefreshing || idx.isRefreshing || us.isRefreshing || fx.isRefreshing;
  const loadingAny = crypto.isLoading || idx.isLoading || us.isLoading || fx.isLoading;

  const refreshAll = () => {
    crypto.refresh();
    idx.refresh();
    us.refresh();
    fx.refresh();
  };

  const lastUpdated = useMemo(() => {
    const stamps = [crypto.lastUpdated, idx.lastUpdated, us.lastUpdated, fx.lastUpdated].filter((v): v is number => v != null);
    return stamps.length > 0 ? Math.max(...stamps) : null;
  }, [crypto.lastUpdated, idx.lastUpdated, us.lastUpdated, fx.lastUpdated]);

  const tickers = useMemo(() => {
    const items: Array<{ key: string; code: string; quote?: MarketQuote; tab: TabId }> = [
      { key: 'BTC', code: 'BTC', quote: crypto.quotes.BTC, tab: 'crypto' },
      { key: 'ETH', code: 'ETH', quote: crypto.quotes.ETH, tab: 'crypto' },
      { key: 'SOL', code: 'SOL', quote: crypto.quotes.SOL, tab: 'crypto' },
      { key: 'GC=F', code: 'XAU/USD', quote: fx.quotes['GC=F'], tab: 'fx' },
      { key: 'IDR=X', code: 'USD/IDR', quote: fx.quotes['IDR=X'], tab: 'fx' },
      { key: '^JKSE', code: 'IHSG', quote: idx.quotes['^JKSE'], tab: 'stocks' },
    ];
    return items;
  }, [crypto.quotes, fx.quotes, idx.quotes]);

  const tabOptions: ReadonlyArray<{ value: TabId; label: string }> = [
    { value: 'news', label: 'Berita' },
    { value: 'crypto', label: 'Crypto' },
    { value: 'stocks', label: 'Saham' },
    { value: 'fx', label: 'Forex & Komoditas' },
  ];

  const activeError = tab === 'crypto'
    ? crypto.error
    : tab === 'stocks'
      ? (idx.error ?? us.error)
      : tab === 'fx'
        ? fx.error
        : null;

  const activeLoading = tab === 'crypto'
    ? crypto.isLoading && Object.keys(crypto.quotes).length === 0
    : tab === 'stocks'
      ? (idx.isLoading || us.isLoading) && Object.keys(idx.quotes).length === 0 && Object.keys(us.quotes).length === 0
      : tab === 'fx'
        ? fx.isLoading && Object.keys(fx.quotes).length === 0
        : false;

  return (
    <div className="mx-auto max-w-[1120px] pb-10">
      <PageHeader
        title="Pasar"
        subtitle="Harga live saham, crypto, valas & komoditas"
        actions={
          <IconButton onClick={refreshAll} aria-label="Perbarui harga pasar" disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </IconButton>
        }
      />

      <div className="space-y-5 px-4 sm:px-6 lg:px-8">
        {/* Live ticker strip */}
        <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {tickers.map((item) => {
            const q = item.quote;
            const up = (q?.changePercent ?? 0) > 0;
            const down = (q?.changePercent ?? 0) < 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.tab)}
                className="flex min-w-[140px] flex-shrink-0 flex-col items-start rounded-[16px] border border-hairline bg-surface px-4 py-3 text-left transition-colors hover:bg-[#232325]"
              >
                <span className="text-[12px] font-semibold text-muted">{item.code}</span>
                <span className="mt-0.5 text-[16px] font-semibold text-ink tabular">
                  {q ? formatNativePrice(q.price, q.currency) : (activeLoading ? '…' : '—')}
                </span>
                <span className={`mt-0.5 text-[12px] font-medium tabular ${up ? 'text-positive' : down ? 'text-negative' : 'text-faint'}`}>
                  {q ? `${up ? '+' : down ? '−' : ''}${Math.abs(q.changePercent).toFixed(2)}%` : 'menunggu data'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tabs + status */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl options={tabOptions} value={tab} onChange={setTab} />
          <div className="flex items-center gap-2">
            {tab !== 'news' && watchlist.length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyWatch((v) => !v)}
                aria-pressed={onlyWatch}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  onlyWatch ? 'bg-gold/15 text-gold' : 'bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                <Star size={13} fill={onlyWatch ? 'currentColor' : 'none'} /> Favorit
              </button>
            )}
            {tab !== 'news' && (
              <span className="text-[12px] text-faint tabular">
                {loadingAny && !lastUpdated
                  ? 'Memuat…'
                  : lastUpdated
                    ? `Diperbarui ${new Date(lastUpdated).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                    : ''}
              </span>
            )}
          </div>
        </div>

        {activeError && tab !== 'news' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-warning/10 px-4 py-3 text-[13px] text-warning">
            <span>{activeError}</span>
            <button type="button" onClick={refreshAll} className="font-semibold underline underline-offset-2">Coba lagi</button>
          </div>
        )}

        {tab === 'news' && <MarketNews />}

        {tab !== 'news' && activeLoading && (
          <Card className="space-y-4 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </Card>
        )}

        {tab === 'crypto' && !activeLoading && (
          <>
            <QuoteList
              title="Crypto"
              instruments={CRYPTO}
              quotes={crypto.quotes}
              watchlist={watchlist}
              onToggleWatch={toggleWatch}
              showWatchFilter
              onlyWatch={onlyWatch}
            />
            <p className="px-1 text-[12px] text-faint">Harga indikatif dalam USD dari CoinGecko, diperbarui otomatis tiap 30 detik.</p>
          </>
        )}

        {tab === 'stocks' && !activeLoading && (
          <>
            <QuoteList
              title="Bursa Indonesia (IDX)"
              instruments={IDX}
              quotes={idx.quotes}
              watchlist={watchlist}
              onToggleWatch={toggleWatch}
              showWatchFilter
              onlyWatch={onlyWatch}
            />
            <QuoteList
              title="Amerika Serikat"
              instruments={US}
              quotes={us.quotes}
              watchlist={watchlist}
              onToggleWatch={toggleWatch}
              showWatchFilter
              onlyWatch={onlyWatch}
            />
            <p className="px-1 text-[12px] text-faint">Harga dari Yahoo Finance (mata uang asli masing-masing bursa), diperbarui otomatis tiap 30 detik.</p>
          </>
        )}

        {tab === 'fx' && !activeLoading && (
          <>
            <QuoteList
              title="Valas & Komoditas"
              instruments={FX}
              quotes={fx.quotes}
              watchlist={watchlist}
              onToggleWatch={toggleWatch}
              showWatchFilter
              onlyWatch={onlyWatch}
            />
            <p className="px-1 text-[12px] text-faint">Kontrak berjangka dan kurs dari Yahoo Finance. Harga dapat tertunda beberapa menit.</p>
          </>
        )}
      </div>
    </div>
  );
}

export default MarketTerminal;
