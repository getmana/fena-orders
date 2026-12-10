import type { ApiCountry, ApiCurrency } from '@/lib/api/types';

const LOCALE_BY_CURRENCY: Record<ApiCurrency, string> = {
  GBP: 'en-GB',
  EUR: 'en-IE',
};

const FORMATTERS = new Map<ApiCurrency, Intl.NumberFormat>();

const formatterFor = (currency: ApiCurrency): Intl.NumberFormat => {
  let formatter = FORMATTERS.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE_BY_CURRENCY[currency], {
      style: 'currency',
      currency,
    });
    FORMATTERS.set(currency, formatter);
  }
  return formatter;
};

const DECIMAL_BASE = 10;

/**
 * Formats integer minor units for display ("£89.00"). Display only, not pricing:
 * the minor-unit exponent comes from the currency's own fraction digits.
 */
export const formatMoney = (
  amountMinor: number,
  currency: ApiCurrency,
): string => {
  const formatter = formatterFor(currency);
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  return formatter.format(amountMinor / DECIMAL_BASE ** fractionDigits);
};

const BPS_PER_UNIT = 10_000;
const MAX_PERCENT_FRACTION_DIGITS = 2;
const PERCENT_FORMATTER = new Intl.NumberFormat('en-GB', {
  style: 'percent',
  maximumFractionDigits: MAX_PERCENT_FRACTION_DIGITS,
});

/** Formats basis points as a percentage ("12.5%"). Display only, not pricing. */
export const formatPercentBps = (bps: number): string =>
  PERCENT_FORMATTER.format(bps / BPS_PER_UNIT);

const REGION_NAMES = new Intl.DisplayNames('en-GB', { type: 'region' });

/** "GB" → "United Kingdom". */
export const countryName = (code: ApiCountry): string =>
  REGION_NAMES.of(code) ?? code;
