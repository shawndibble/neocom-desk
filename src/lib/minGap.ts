import { MINUTE_MS } from './age';

export const FOCUS_REFRESH_MIN_GAP_MS = 2 * MINUTE_MS;

export function createMinGap(gapMs: number) {
  let last = -Infinity;
  return {
    mark: () => void (last = Date.now()),
    due: () => Date.now() - last >= gapMs,
  };
}
