import { useTranslation } from 'react-i18next';
import { Button, Eyebrow, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useNow } from '@/lib/useNow';
import type { LayerData, LegendEntry, MapLayer } from './layers/types';
import { FAINT_DOT } from './layers/plain';
import { useStarMap } from './starMapContext';

function Swatch({ color, ring = false, warn = false, label }: LegendEntry) {
  if (warn)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Icon.Warn aria-hidden className="text-warning" />
        {label}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden
        className="inline-block size-2.5 rounded-full"
        style={
          ring || color === null
            ? { border: `2px solid ${color ?? FAINT_DOT}` }
            : { background: color }
        }
      />
      {label}
    </span>
  );
}

export function MapLegend({ layer, data }: { layer: MapLayer; data: LayerData<unknown> }) {
  const { t } = useTranslation();
  const { overlays } = useStarMap();
  const now = useNow();
  const extras = overlays.flatMap((o) => o.legend ?? []);
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Eyebrow>{t(layer.labelKey)}</Eyebrow>
        {data.status === 'ready' && layer.ageNote && (
          <span className="text-text-dim">{layer.ageNote(data, t, now)}</span>
        )}
        {data.status === 'loading' && (
          <span className="inline-flex items-center gap-1 text-text-dim">
            <Spinner size="sm" /> {t('travel.starMap.layerLoading')}
          </span>
        )}
        {data.status === 'failed' && (
          <span className="inline-flex items-center gap-2 text-warning">
            {t('travel.starMap.layerFailed')}
            {data.retry && (
              <Button size="sm" onClick={data.retry}>
                {t('common.retry')}
              </Button>
            )}
          </span>
        )}
      </div>
      {data.status === 'ready' && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-text-dim">
          {layer.legend(data, t).map((entry) => (
            <Swatch key={entry.label} {...entry} />
          ))}
        </div>
      )}
      {extras.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-text-dim">
          {extras.map((entry) => (
            <Swatch key={entry.label} {...entry} />
          ))}
        </div>
      )}
    </div>
  );
}
