import { ArrowUpRight, Newspaper, TrendingDown, TrendingUp, Minus, Radio } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed';
import type { NewsItemPayload, NewsSentiment } from '../hooks/useNewsStream';
import { Badge, Card, Skeleton } from './ui';

function timeLabel(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function SentimentTag({ sentiment }: { sentiment: NewsSentiment }) {
  const map = {
    bullish: { label: 'Bullish', cls: 'text-positive', Icon: TrendingUp },
    bearish: { label: 'Bearish', cls: 'text-negative', Icon: TrendingDown },
    neutral: { label: 'Netral', cls: 'text-muted', Icon: Minus },
  } as const;
  const { label, cls, Icon } = map[sentiment];
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${cls}`}>
      <Icon size={12} /> {label}
    </span>
  );
}

function NewsRow({ item }: { item: NewsItemPayload }) {
  const content = (
    <>
      <div className="flex items-center gap-2 text-[12px] text-faint">
        <span className="font-medium text-muted">{item.source}</span>
        <span>·</span>
        <span>{timeLabel(item.timestamp)}</span>
        <span className="ml-auto"><SentimentTag sentiment={item.sentiment} /></span>
      </div>
      <h3 className="mt-1.5 text-[16px] font-semibold leading-snug tracking-[-0.01em] text-ink group-hover:text-white">
        {item.headline}
      </h3>
      {item.summary && (
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{item.summary}</p>
      )}
      {item.implication && (
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{item.implication}</p>
      )}
      {item.watchSymbols.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.watchSymbols.map((symbol) => (
            <span key={symbol} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted tabular">
              {symbol}
            </span>
          ))}
        </div>
      )}
    </>
  );

  if (item.url) {
    return (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block px-4 py-4 transition-colors hover:bg-white/[0.03] sm:px-5"
      >
        {content}
        <span className="mt-2 inline-flex items-center gap-0.5 text-[12px] font-medium text-accent">
          Baca di {item.source} <ArrowUpRight size={12} />
        </span>
      </a>
    );
  }

  return <article className="px-4 py-4 sm:px-5">{content}</article>;
}

export function MarketNews() {
  const { items, mode } = useNewsFeed();

  const status = mode === 'live'
    ? (
      <Badge tone="positive">
        <Radio size={12} /> Live
      </Badge>
    )
    : mode === 'simulated'
      ? <Badge tone="warning">Simulasi</Badge>
      : <Badge tone="neutral">Memuat…</Badge>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-surface-2 text-muted">
            <Newspaper size={18} />
          </span>
          <div>
            <h2 className="text-[17px] font-semibold text-ink">Berita pasar</h2>
            <p className="text-[13px] text-muted">
              {mode === 'live'
                ? 'Marketaux + Yahoo Finance, MarketWatch, CNBC, Cointelegraph'
                : mode === 'simulated'
                  ? 'Berita contoh — bukan berita nyata'
                  : 'Menghubungkan ke sumber berita…'}
            </p>
          </div>
        </div>
        {status}
      </div>

      {mode === 'simulated' && (
        <div className="rounded-[16px] bg-warning/10 px-4 py-3 text-[13px] leading-relaxed text-warning">
          Sumber berita live sedang tidak dapat dihubungi, jadi yang tampil di bawah adalah <strong>konten simulasi</strong> untuk demo — jangan dijadikan dasar keputusan investasi.
        </div>
      )}

      {mode === 'loading' ? (
        <Card className="space-y-4 p-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-hairline">
            {items.map((item) => (
              <li key={item.id}>
                <NewsRow item={item} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default MarketNews;
