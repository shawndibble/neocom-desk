import type { TFunction } from 'i18next';
import type { MapSystem } from '@/engine/starMap/model';

export interface DotStyle {
  fill: string | null;
  r: number;
  ring?: string;
  arc?: number;
  glow?: boolean;
}

export interface HeatSpot {
  color: string;
  step: number;
}

export interface LayerData<V> {
  values: ReadonlyMap<number, V>;
  fetchedAt: Date | null;
  status: 'loading' | 'ready' | 'failed';
  retry?: () => void;
}

export interface LegendEntry {
  key?: string;
  color: string | null;
  label: string;
  ring?: boolean;
  warn?: boolean;
}

export interface Feed<V> {
  values: ReadonlyMap<number, V>;
  fetchedAt: Date | null;
}

export interface MapLayer<V = unknown> {
  id: string;
  order: number;
  labelKey: string;
  load(): Promise<Feed<V>>;
  dot(system: MapSystem, value: V | undefined): DotStyle;
  figure?(system: MapSystem, value: V | undefined): { text: string; color?: string } | null;
  figureInPanelHeader?: boolean;
  badge?(system: MapSystem, value: V | undefined): { text: string; color?: string } | null;
  heat?(system: MapSystem, value: V | undefined): HeatSpot | null;
  regionTint?(data: LayerData<V>, systems: readonly MapSystem[]): ReadonlyMap<number, string>;
  legend(data: LayerData<V>, t: TFunction): LegendEntry[];
  legendKey?(value: V | undefined): string;
  ageNote?(data: LayerData<V>, t: TFunction, now: number): string;
}

export function defineLayer<V>(layer: MapLayer<V>): MapLayer {
  return layer;
}
