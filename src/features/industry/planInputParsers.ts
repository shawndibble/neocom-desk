import { clampPct } from '@/lib/clampPct';
import { unmaskNumber } from '@/lib/numberMask';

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
  const trimmed = raw.replace('%', '').trim();
  if (trimmed === '') return undefined;
  const n = unmaskNumber(/^\d*,\d{1,2}$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed);
  if (n === undefined || !(n > 0) || n > 1000) return current;
  return n === 100 ? undefined : n;
}

export function parseSpreadJobs(current: number | undefined, raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = unmaskNumber(raw);
  if (n === undefined || !Number.isInteger(n) || n < 1) return current;
  return n === 1 ? undefined : n;
}
