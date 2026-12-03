import { clampPct } from '@/lib/clampPct';
import { originalSpreadJobsOf } from '@/engine/industry/blueprintAcquisition';
import { DEFAULT_PRICE_PERCENT, isValidPricePercent } from '@/features/market/pricePercent';
import { unmaskNumber } from '@/lib/numberMask';
import { parsePercent } from '@/lib/parsePercent';

export function parseOrKeep(
  current: number,
  raw: string,
  transform: (n: number) => number
): number {
  const n = unmaskNumber(raw);
  return n === undefined ? current : transform(n);
}

export function parseTaxPct(current: number, raw: string): number {
  const trimmed = raw.trim();
  const normalized = /^\d*,\d{1,2}$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed;
  return parseOrKeep(current, normalized, clampPct);
}

export function parseMaterialPricePct(
  current: number | undefined,
  raw: string
): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = parsePercent(raw.replace('%', ''));
  if (n === null || !(n > 0) || !isValidPricePercent(n)) return current;
  return n === DEFAULT_PRICE_PERCENT ? undefined : n;
}

export function parseSpreadJobs(current: number | undefined, raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = unmaskNumber(raw);
  if (n === undefined || !Number.isInteger(n) || n < 1) return current;
  return originalSpreadJobsOf(n);
}

export function parsePositivePrice(current: number | undefined, raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = unmaskNumber(raw);
  return n !== undefined && n > 0 ? n : current;
}
