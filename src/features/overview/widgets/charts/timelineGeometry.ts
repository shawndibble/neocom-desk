import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { rootFontScale } from '@/lib/fontScale';

export const STACK_BELOW_PX = 520;
const BAR_PAD_PX = 8;
const MIN_NAME_CHARS = 3;
const TICK_GAP_PX = 6;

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

interface Tick {
  atMs: number;
  label: string;
}

export function labelledTicks<T extends Tick>(
  ticks: readonly T[],
  axis: { from: number; to: number },
  plotPx: number,
  scale: number = rootFontScale()
): T[] {
  const span = axis.to - axis.from;
  if (plotPx <= 0 || span <= 0 || ticks.length < 2) return [...ticks];
  const pitchPx = Math.min(
    ...ticks.slice(1).map((tick, i) => ((tick.atMs - ticks[i]!.atMs) / span) * plotPx)
  );
  const widestPx = Math.max(...ticks.map((tick) => chartLabelWidthPx(tick.label, scale)));
  const stride = Math.max(1, Math.ceil((widestPx + TICK_GAP_PX * scale) / pitchPx));
  return ticks.filter((_, i) => i % stride === 0);
}
