import { FAINT_DOT } from './plain';
import type { DotStyle, MapLayer } from './types';

const HIDDEN_DOT: DotStyle = { fill: FAINT_DOT, r: 2 };

export function withHidden(layer: MapLayer, hidden: ReadonlySet<string>): MapLayer {
  const { legendKey, figure, heat, regionTint } = layer;
  if (!legendKey || hidden.size === 0) return layer;
  const isHidden = (value: unknown) => hidden.has(legendKey(value));
  return {
    ...layer,
    dot: (system, value) => (isHidden(value) ? HIDDEN_DOT : layer.dot(system, value)),
    figure: figure && ((system, value) => (isHidden(value) ? null : figure(system, value))),
    heat: heat && ((system, value) => (isHidden(value) ? null : heat(system, value))),
    regionTint:
      regionTint &&
      ((data, systems) =>
        regionTint(
          { ...data, values: new Map([...data.values].filter(([, v]) => !isHidden(v))) },
          systems
        )),
  };
}
