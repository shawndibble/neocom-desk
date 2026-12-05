import { createNumberFormat } from '@/lib/numberLocale';
import { signTone } from '@/lib/share';

const byDecimals = new Map<number, (value: number) => string>();

export function fmt(value: number, decimals: number): string {
  let format = byDecimals.get(decimals);
  if (!format) {
    format = createNumberFormat({
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    byDecimals.set(decimals, format);
  }
  return format(value);
}

export function deltaTone(
  kind: 'more' | 'less',
  before: number,
  now: number
): 'good' | 'bad' | 'neutral' {
  const change =
    before === 0 ? now - before : Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
  return signTone(kind === 'more' ? change : -change) ?? 'neutral';
}
