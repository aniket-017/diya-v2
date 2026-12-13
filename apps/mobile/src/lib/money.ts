import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ExpenseCategory } from '@diya/core';

import { useStore } from './store';

/** Region → currency for the common cases (fallback: the phone's region, else INR). */
const REGION_CURRENCY: Record<string, string> = {
  IN: 'INR', US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD',
  JP: 'JPY', CN: 'CNY', KR: 'KRW', ID: 'IDR', MY: 'MYR', PH: 'PHP', TH: 'THB', VN: 'VND', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR',
  BR: 'BRL', MX: 'MXN', ZA: 'ZAR', NG: 'NGN', KE: 'KES', EG: 'EGP', TR: 'TRY', RU: 'RUB', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN',
  DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', IE: 'EUR', PT: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR',
};

/** Currencies offered in Money settings. */
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD', 'JPY', 'PKR', 'BDT', 'NPR', 'LKR', 'MYR', 'IDR', 'PHP', 'ZAR', 'NGN', 'BRL', 'MXN'];

export function autoCurrency(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions();
    if (/Asia\/(Kolkata|Calcutta)/.test(loc.timeZone)) return 'INR';
    const region = loc.locale.replace('_', '-').split('-').find((p, i) => i > 0 && /^[A-Z]{2}$/.test(p));
    if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
  } catch {}
  return 'INR';
}

export function currencyCode(): string {
  return useStore.getState().currency ?? autoCurrency();
}

/** ₹1,240 / $12.50; whole numbers without decimals. `compact` → ₹12.4K */
export function formatMoney(n: number, code = currencyCode(), compact = false): string {
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: compact ? 1 : Number.isInteger(n) ? 0 : 2,
      minimumFractionDigits: 0,
      ...(compact ? { notation: 'compact' } : {}),
    }).format(n);
  } catch {
    return `${code} ${Math.round(n * 100) / 100}`;
  }
}

/** Just the symbol (₹, $, €) */
export function currencySymbol(code = currencyCode()): string {
  return formatMoney(0, code).replace(/[\d.,\s]/g, '') || code;
}

export function useMoney() {
  const currency = useStore((s) => s.currency) ?? autoCurrency();
  return { code: currency, fmt: (n: number, compact = false) => formatMoney(n, currency, compact), symbol: currencySymbol(currency) };
}

export const CATEGORY_ICON: Record<ExpenseCategory, keyof typeof Ionicons.glyphMap> = {
  food: 'fast-food',
  transport: 'car',
  shopping: 'bag-handle',
  bills: 'receipt',
  home: 'home',
  health: 'medkit',
  fun: 'film',
  learning: 'book',
  gifts: 'gift',
  other: 'ellipsis-horizontal-circle',
};

export const CATEGORY_COLOR: Record<ExpenseCategory, string> = {
  food: '#FFB22C',
  transport: '#7CC4FF',
  shopping: '#FF8FB1',
  bills: '#B59CFF',
  home: '#8EE3C8',
  health: '#FF7A7A',
  fun: '#FFD36E',
  learning: '#9AD0FF',
  gifts: '#FFA8E0',
  other: '#A9A3C9',
};
