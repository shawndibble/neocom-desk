import { useEffect } from 'react';
import type { LayerData, MapLayer } from './types';

export interface FedLayer {
  id: string;
  data: LayerData<unknown>;
}

export function LayerFeed({ layer, onData }: { layer: MapLayer; onData: (fed: FedLayer) => void }) {
  const data = layer.useData();
  useEffect(() => onData({ id: layer.id, data }), [layer.id, data, onData]);
  return null;
}
