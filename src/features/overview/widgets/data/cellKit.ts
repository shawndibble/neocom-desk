import type { CorpLabel } from '@/features/corp/corpTicker';
import { fractionBar, shareText, signTone } from '@/lib/share';
import type { TableCell } from './types';

export { fractionBar };

export type CellTone = 'good' | 'caution' | 'bad';

export function signedCell(text: string, value: number): TableCell {
  const tone = signTone(value);
  return tone ? { text, tone } : text;
}

export function shareCell(part: number, whole: number, none = '0%'): TableCell {
  const share = fractionBar(Math.max(0, part), whole);
  return share === undefined ? none : { text: shareText(part, whole), bar: share };
}

export function corpCell(corp: CorpLabel): TableCell {
  return { text: corp.ticker, hint: corp.name };
}
