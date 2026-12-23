import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'crypto';

type Sentiment = 'bullish' | 'bearish' | 'neutral';

type NewsItem = {
  id: string;
  title: string;
  summary?: string;
  source: string;
  url: string;
  symbols?: string[];
  timeAgo: string;
  publishedAt: string;
  sentiment: Sentiment;
};

type Feed = { url: string; source: string; max: number };

// Real, public RSS feeds + optional Marketaux API. No invented headlines: if
// every source fails the endpoint answers 503 and the client shows its
// explicitly-labelled demo feed.
const FEEDS: Feed[] = [
  { url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=^GSPC&region=US&lang=en-US', source: 'Yahoo Finance', max: 6 },
  { url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', source: 'MarketWatch', max: 5 },
  { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC', max: 5 },
  { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph', max: 4 },
];

interface MarketauxEntity {
  symbol?: string;
  name?: string;
  sentiment_score?: number | null;
  match_score?: number | null;
}

interface MarketauxItem {
  uuid?: string;
  title?: string;
  description?: string;
  snippet?: string;
  url?: string;
  source?: string;
  published_at?: string;
  entities?: MarketauxEntity[];
}

const FEED_CACHE_MS = 90_000;
let feedCache: { expires: number; items: NewsItem[] } | null = null;

const BULLISH = ['surge', 'rally', 'breakout', 'beats', 'upgrade', 'record high', 'soar', 'bull', 'gain', 'jump', 'rise', 'climb', 'top', 'boost'];
const BEARISH = ['plunge', 'selloff', 'sell-off', 'downgrade', 'miss', 'hack', 'breach', 'lawsuit', 'crackdown', 'bear', 'drop', 'fall', 'decline', 'slump', 'cut', 'slide', 'tumble', 'warn'];

function timeAgoFrom(date: Date): string {
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const s = Math.floor(diffMs / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function sentimentFromTitle(title: string): Sentiment {
  const t = title.toLowerCase();
  const bull = BULLISH.some((k) => t.includes(k));
  const bear = BEARISH.some((k) => t.includes(k));
  if (bull && !bear) return 'bullish';
  if (bear && !bull) return 'bearish';
  return 'neutral';
}

function hashId(input: string): string {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, 12);
}

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tagValue(itemXml: string, tag: string): string {
  const match = itemXml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? decodeEntities(match[1]) : '';
}

function parseFeed(xml: string, feed: Feed): NewsItem[] {
  const items: NewsItem[] = [];
  const matches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const raw of matches.slice(0, feed.max)) {
    const title = tagValue(raw, 'title');
    if (!title) continue;
    const link = tagValue(raw, 'link') || tagValue(raw, 'guid');
    const pubDateRaw = tagValue(raw, 'pubDate');
    const date = pubDateRaw ? new Date(pubDateRaw) : new Date();
    const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
    const source = tagValue(raw, 'source') || feed.source;
    const publishedAt = validDate.toISOString();
    items.push({
      id: hashId(`${source}:${title}:${publishedAt}`),
      title,
      source,
      url: /^https?:\/\//.test(link) ? link : '',
      timeAgo: timeAgoFrom(validDate),
      publishedAt,
      sentiment: sentimentFromTitle(title),
    });
  }
  return items;
}

async function fetchFeed(feed: Feed): Promise<NewsItem[]> {
  try {
    const response = await fetch(feed.url, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36',
        accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.1',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return [];
    return parseFeed(await response.text(), feed);
  } catch {
    return [];
  }
}

function sentimentFromEntities(entities: MarketauxEntity[] | undefined, title: string): Sentiment {
  if (!entities || entities.length === 0) return sentimentFromTitle(title);
  let weighted = 0;
  let weight = 0;
  for (const entity of entities) {
    const score = entity.sentiment_score;
    if (typeof score !== 'number' || !Number.isFinite(score)) continue;
    const w = typeof entity.match_score === 'number' && entity.match_score > 0 ? entity.match_score : 1;
    weighted += score * w;
    weight += w;
  }
  if (weight === 0) return sentimentFromTitle(title);
  const avg = weighted / weight;
  if (avg > 0.12) return 'bullish';
  if (avg < -0.12) return 'bearish';
  return 'neutral';
}

async function fetchMarketaux(): Promise<NewsItem[]> {
  const token = process.env.MARKETAUX_API_KEY;
  if (!token) return [];

  try {
    const publishedAfter = new Date(Date.now() - 24 * 60 * 60_000).toISOString().slice(0, 16);
    const url = new URL('https://api.marketaux.com/v1/news/all');
    url.searchParams.set('countries', 'us');
    url.searchParams.set('language', 'en');
    url.searchParams.set('filter_entities', 'true');
    url.searchParams.set('limit', '10');
    url.searchParams.set('published_after', publishedAfter);
    url.searchParams.set('api_token', token);

    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'OmniWealth/1.0' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      console.warn('[news] Marketaux HTTP', response.status);
      return [];
    }
    const payload = await response.json() as { data?: MarketauxItem[] };
    const rows = Array.isArray(payload.data) ? payload.data : [];

    return rows.flatMap((item): NewsItem[] => {
      const title = decodeEntities(item.title ?? '');
      if (!title) return [];
      const date = item.published_at ? new Date(item.published_at) : new Date();
      const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
      const publishedAt = validDate.toISOString();
      const summaryRaw = decodeEntities(item.description || item.snippet || '');
      const summary = summaryRaw.length > 240 ? `${summaryRaw.slice(0, 237).trim()}…` : summaryRaw || undefined;
      const symbols = [...new Set(
        (item.entities ?? [])
          .slice()
          .sort((a, b) => (b.match_score ?? 0) - (a.match_score ?? 0))
          .map((e) => (e.symbol ?? '').toUpperCase())
          .filter((s) => /^[A-Z0-9.-]{1,10}$/.test(s)),
      )].slice(0, 4);

      return [{
        id: hashId(`marketaux:${item.uuid ?? title}:${publishedAt}`),
        title,
        summary,
        source: item.source || 'Marketaux',
        url: /^https?:\/\//.test(item.url ?? '') ? item.url! : '',
        symbols,
        timeAgo: timeAgoFrom(validDate),
        publishedAt,
        sentiment: sentimentFromEntities(item.entities, title),
      }];
    });
  } catch (error) {
    console.warn('[news] Marketaux failed:', error instanceof Error ? error.message : error);
    return [];
  }
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Only GET requests are supported' });
  }

  if (feedCache && feedCache.expires > Date.now()) {
    response.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return response.status(200).json(feedCache.items);
  }

  try {
    const [marketaux, ...batches] = await Promise.all([fetchMarketaux(), ...FEEDS.map((feed) => fetchFeed(feed))]);
    const seen = new Set<string>();
    const items: NewsItem[] = [];
    for (const item of [...marketaux, ...batches.flat()]) {
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    const time = (item: NewsItem) => {
      const t = new Date(item.publishedAt).getTime();
      return Number.isNaN(t) ? 0 : t;
    };
    items.sort((a, b) => time(b) - time(a));

    if (items.length === 0) {
      return response.status(503).json({
        error: 'NEWS_UNAVAILABLE',
        message: 'Semua sumber berita sedang tidak dapat dihubungi. Coba lagi beberapa saat.',
      });
    }

    const limited = items.slice(0, 24);
    feedCache = { expires: Date.now() + FEED_CACHE_MS, items: limited };
    response.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return response.status(200).json(limited);
  } catch (error) {
    console.error('[news] request failed:', error instanceof Error ? error.message : error);
    return response.status(503).json({
      error: 'NEWS_UNAVAILABLE',
      message: 'Gagal mengambil berita pasar.',
    });
  }
}
