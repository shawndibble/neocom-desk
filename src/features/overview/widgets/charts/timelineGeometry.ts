import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { rootFontScale } from '@/lib/fontScale';

export const STACK_BELOW_PX = 520;
const BAR_PAD_PX = 8;
const MIN_NAME_CHARS = 3;

export const timelineStacks = (widthPx: number, scale: number = rootFontScale()): boolean =>
  widthPx > 0 && widthPx < STACK_BELOW_PX * scale;

export function barNameShows(
  label: string,
  barPx: number,
  scale: number = rootFontScale()
): boolean {
  if (barPx <= 0) return true;
  const chars = [...label];
  const shortest =
    chars.length <= MIN_NAME_CHARS ? label : `${chars.slice(0, MIN_NAME_CHARS).join('')}…`;
  return chartLabelWidthPx(shortest, scale) + BAR_PAD_PX * scale <= barPx;
}
