import { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { USD_TO_IDR_FALLBACK } from '../services/api';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Converts an IDR base amount to the user's selected display currency. */
function convert(valueIDR: number, currency: 'Rp' | '$'): number {
  return currency === '$' ? valueIDR / USD_TO_IDR_FALLBACK : valueIDR;
}

function formatFull(valueIDR: number, currency: 'Rp' | '$'): string {
  const value = convert(valueIDR, currency);
  return currency === '$' ? usdFormatter.format(value) : idrFormatter.format(value);
}

function formatCompact(valueIDR: number, currency: 'Rp' | '$'): string {
  const value = convert(valueIDR, currency);
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (currency === '$') {
    if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    return `${sign}$${abs.toFixed(2)}`;
  }
  if (abs >= 1_000_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000_000).toFixed(1)} T`;
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)} jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
  return `${sign}Rp ${abs.toFixed(0)}`;
}

export function useMoney() {
  const currency = useAppStore((s) => s.currency);

  return useMemo(() => ({
    currency,
    /** Full currency, e.g. Rp 13.000.000 */
    money: (valueIDR: number) => formatFull(valueIDR, currency),
    /** Compact currency, e.g. Rp 13.0 jt */
    compact: (valueIDR: number) => formatCompact(valueIDR, currency),
    /** Signed full currency, e.g. +Rp 1.250.000 */
    signed: (valueIDR: number) => `${valueIDR > 0 ? '+' : valueIDR < 0 ? '−' : ''}${formatFull(Math.abs(valueIDR), currency)}`,
    /** Signed percent with dot decimal, e.g. +1.24% */
    percent: (value: number, digits = 2) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(digits)}%`,
  }), [currency]);
}

/** Format an arbitrary price in its native currency (used by market terminal). */
export function formatNativePrice(price: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'IDR') {
    return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: price >= 100 ? 0 : 2 }).format(price)}`;
  }
  if (cur === 'USD' || cur === 'USDT') {
    const digits = price >= 1000 ? 2 : price >= 1 ? 2 : 4;
    return `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits }).format(price)}`;
  }
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(price);
  } catch {
    return `${cur} ${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
}
