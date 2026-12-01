import { defineLayer, type LayerData } from './types';

export const FAINT_DOT = '#3a4656';
const NOTHING: LayerData<never> = {
  values: new Map<number, never>(),
  fetchedAt: null,
  status: 'ready',
};

export const PLAIN_LAYER = defineLayer<never>({
  id: 'plain',
  order: -1,
  labelKey: 'travel.starMap.layer.plain',
  useData: () => NOTHING,
  dot: () => ({ fill: FAINT_DOT, r: 2 }),
  legend: () => [],
});
