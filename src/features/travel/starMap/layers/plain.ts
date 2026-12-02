import { defineLayer, type Feed } from './types';

export const FAINT_DOT = '#3a4656';

export const NO_FEED = (): Promise<Feed<never>> =>
  Promise.resolve({ values: new Map<number, never>(), fetchedAt: null });

export const PLAIN_LAYER = defineLayer<never>({
  id: 'plain',
  order: -1,
  labelKey: 'travel.starMap.layer.plain',
  load: NO_FEED,
  dot: () => ({ fill: FAINT_DOT, r: 2 }),
  legend: () => [],
});
