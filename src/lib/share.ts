import { formatNumber } from '@/lib/numberLocale';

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

export function signTone(value: number): 'good' | 'bad' | undefined {
  if (!Number.isFinite(value) || value === 0) return undefined;
  return value > 0 ? 'good' : 'bad';
}
