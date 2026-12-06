import { useCallback, useMemo, useState } from 'react';
import { PLAIN_LAYER } from './layers/plain';
import { layerById } from './layers/registry';
import { useLayerFeed } from './layers/useLayerFeed';
import { withHidden } from './layers/withHidden';
import type { LegendFilter } from '@/components/ui';

const NONE_HIDDEN: ReadonlySet<string> = new Set();

export function useColorBy(colorBy: string) {
  const layer = layerById(colorBy);
  const data = useLayerFeed(layer);
  const [state, setState] = useState({ layerId: layer.id, hidden: NONE_HIDDEN });
  if (state.layerId !== layer.id) setState({ layerId: layer.id, hidden: NONE_HIDDEN });
  const { hidden } = state;
  const ready = data.status === 'ready';
  const shownLayer = useMemo(
    () => (ready ? withHidden(layer, hidden) : PLAIN_LAYER),
    [ready, layer, hidden]
  );
  const onHiddenChange = useCallback(
    (next: ReadonlySet<string>) => setState({ layerId: layer.id, hidden: next }),
    [layer.id]
  );
  const legendFilter: LegendFilter = useMemo(
    () => ({ hidden, onHiddenChange }),
    [hidden, onHiddenChange]
  );
  return { layer, data, shownLayer, legendFilter };
}
