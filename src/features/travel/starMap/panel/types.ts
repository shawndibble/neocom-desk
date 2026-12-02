import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import type { LayerData, MapLayer } from '../layers/types';

export interface PanelSectionProps {
  system: MapSystem;
  model: StarMapModel;
  layer: MapLayer;
  data: LayerData<unknown>;
}
