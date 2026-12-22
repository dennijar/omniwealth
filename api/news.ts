import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'crypto';

type Sentiment = 'bullish' | 'bearish' | 'neutral';

type NewsItem = {
  id: string;
  title: string;
  source: string;
  url: string;
  timeAgo: string;
  publishedAt: string;
  sentiment: Sentiment;
};

type Feed = { url: string; source: string; max: number };

// Real, public RSS feeds. No invented headlines: if every feed fails the
// endpoint answers 503 and the client shows its explicitly-labelled demo feed.
const FEEDS: Feed[] = [
  { url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=^GSPC&region=US&lang=en-US', source: 'Yahoo Finance', max: 8 },
  { url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', source: 'MarketWatch', max: 6 },
  { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC', max: 6 },
  { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph', max: 5 },
];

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
    const batches = await Promise.all(FEEDS.map((feed) => fetchFeed(feed)));
    const seen = new Set<string>();
    const items: NewsItem[] = [];
    for (const item of batches.flat()) {
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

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
