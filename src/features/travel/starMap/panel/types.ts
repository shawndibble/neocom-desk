import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import type { LayerData, MapLayer } from '../layers/types';
import type { MapTrip } from '../starMapContext';

export interface PanelSectionProps {
  system: MapSystem;
  model: StarMapModel;
  layer: MapLayer;
  data: LayerData<unknown>;
  trip: MapTrip;
  publicView?: boolean;
}
