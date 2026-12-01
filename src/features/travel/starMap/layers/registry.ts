import type { MapLayer } from './types';

const modules = import.meta.glob<{ default: MapLayer }>('./*Layer.ts', { eager: true });

export const MAP_LAYERS: readonly MapLayer[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order);

export const DEFAULT_LAYER_ID = 'security';

export const LAYER_IDS: readonly string[] = MAP_LAYERS.map((l) => l.id);

export function layerById(id: string): MapLayer {
  return MAP_LAYERS.find((l) => l.id === id) ?? MAP_LAYERS.find((l) => l.id === DEFAULT_LAYER_ID)!;
}
