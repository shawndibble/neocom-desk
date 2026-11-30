import type { CorpLabel } from '@/features/corp/corpTicker';
import { formatNumber } from '@/lib/numberLocale';
import type { TableCell } from './types';

export type CellTone = 'good' | 'caution' | 'bad';

export function signedTone(value: number): CellTone | undefined {
  if (!Number.isFinite(value) || value === 0) return undefined;
  return value > 0 ? 'good' : 'bad';
}

export function signedCell(text: string, value: number): TableCell {
  const tone = signedTone(value);
  return tone ? { text, tone } : text;
}

export function fractionBar(value: number, max: number): number | undefined {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return undefined;
  return Math.min(1, Math.max(0, value / max));
}

export function shareText(part: number, whole: number): string {
  const share = fractionBar(Math.max(0, part), whole);
  if (share === undefined) return '0%';
  const pct = Math.round(share * 100);
  return pct === 0 && part > 0 ? '<1%' : `${formatNumber(pct)}%`;
}

export function shareCell(part: number, whole: number, none = '0%'): TableCell {
  const share = fractionBar(Math.max(0, part), whole);
  return share === undefined ? none : { text: shareText(part, whole), bar: share };
}

export function corpCell(corp: CorpLabel): TableCell {
  return { text: corp.ticker, hint: corp.name };
}
