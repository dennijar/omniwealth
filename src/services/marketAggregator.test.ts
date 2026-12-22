import { describe, expect, it } from 'vitest';
import { normalizeYahooSymbol } from './marketAggregator';

describe('normalizeYahooSymbol', () => {
  it('appends .JK for IDR stocks without a suffix', () => {
    expect(normalizeYahooSymbol({ symbol: 'BBCA', currency: 'IDR', asset_class: 'STOCK' })).toBe('BBCA.JK');
    expect(normalizeYahooSymbol({ symbol: ' bbca ', currency: 'IDR', asset_class: 'STOCK' })).toBe('BBCA.JK');
  });

  it('keeps an explicit exchange suffix', () => {
    expect(normalizeYahooSymbol({ symbol: 'bbca.jk', currency: 'IDR', asset_class: 'STOCK' })).toBe('BBCA.JK');
    expect(normalizeYahooSymbol({ symbol: 'BRK.B', currency: 'USD', asset_class: 'STOCK' })).toBe('BRK.B');
  });

  it('keeps US tickers and indices untouched', () => {
    expect(normalizeYahooSymbol({ symbol: 'AAPL', currency: 'USD', asset_class: 'STOCK' })).toBe('AAPL');
    expect(normalizeYahooSymbol({ symbol: '^JKSE', currency: 'IDR', asset_class: 'STOCK' })).toBe('^JKSE');
    expect(normalizeYahooSymbol({ symbol: 'GC=F', currency: 'USD', asset_class: 'STOCK' })).toBe('GC=F');
  });

  it('does not append .JK for crypto or empty symbols', () => {
    expect(normalizeYahooSymbol({ symbol: 'BTC', currency: 'IDR', asset_class: 'CRYPTO' })).toBe('BTC');
    expect(normalizeYahooSymbol({ symbol: '   ', currency: 'IDR', asset_class: 'STOCK' })).toBeNull();
    expect(normalizeYahooSymbol({ symbol: null, currency: 'IDR', asset_class: 'STOCK' })).toBeNull();
  });
});
