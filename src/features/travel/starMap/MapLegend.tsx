import { useTranslation } from 'react-i18next';
import { Eyebrow, Spinner, textActionClassName } from '@/components/ui';
import {
  focusRingClassName,
  interactiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';
import { useNow } from '@/lib/useNow';
import type { LayerData, LegendEntry, MapLayer } from './layers/types';
import { FAINT_DOT } from './layers/plain';
import { useStarMap } from './starMapContext';

function Swatch({ entry }: { entry: LegendEntry }) {
  const { color, ring = false, warn = false, label } = entry;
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

export interface LegendFilter {
  hidden: ReadonlySet<string>;
  onHiddenChange: (next: ReadonlySet<string>) => void;
}

function FilterActions({ keys, filter }: { keys: readonly string[]; filter: LegendFilter }) {
  const { t } = useTranslation();
  return (
    <span className="ml-auto inline-flex items-center gap-2">
      <button
        type="button"
        className={textActionClassName()}
        disabled={!keys.some((key) => filter.hidden.has(key))}
        onClick={() => filter.onHiddenChange(new Set())}
      >
        {t('travel.starMap.showAll')}
      </button>
      <span aria-hidden className="text-text-dim">
        ·
      </span>
      <button
        type="button"
        className={textActionClassName()}
        disabled={keys.every((key) => filter.hidden.has(key))}
        onClick={() => filter.onHiddenChange(new Set(keys))}
      >
        {t('travel.starMap.hideAll')}
      </button>
    </span>
  );
}

function ToggleSwatch({
  entry,
  filter,
}: {
  entry: LegendEntry & { key: string };
  filter: LegendFilter;
}) {
  const shown = !filter.hidden.has(entry.key);
  return (
    <button
      type="button"
      aria-pressed={shown}
      onClick={() => filter.onHiddenChange(toggleInSet(filter.hidden, entry.key))}
      className={cx(
        'inline-flex items-center rounded-xs hover:text-text',
        tappableRowClassName,
        interactiveClassName,
        focusRingClassName,
        !shown && 'opacity-50'
      )}
    >
      <Swatch entry={shown ? entry : { ...entry, ring: true }} />
    </button>
  );
}

export function MapLegend({
  layer,
  data,
  filter,
}: {
  layer: MapLayer;
  data: LayerData<unknown>;
  filter?: LegendFilter;
}) {
  const { t } = useTranslation();
  const { overlays } = useStarMap();
  const now = useNow();
  const extras = overlays.flatMap((o) => o.legend ?? []);
  const entries = data.status === 'ready' ? layer.legend(data, t) : [];
  const filtering = filter && layer.legendKey ? filter : null;
  const keys = filtering ? entries.flatMap((e) => (e.key ? [e.key] : [])) : [];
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
        {filtering && keys.length > 0 && <FilterActions keys={keys} filter={filtering} />}
      </div>
      {entries.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-text-dim">
          {entries.map((entry) =>
            filtering && entry.key !== undefined ? (
              <ToggleSwatch
                key={entry.key}
                entry={{ ...entry, key: entry.key }}
                filter={filtering}
              />
            ) : (
              <Swatch key={entry.key ?? entry.label} entry={entry} />
            )
          )}
        </div>
      )}
      {extras.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-text-dim">
          {extras.map((entry) => (
            <Swatch key={entry.label} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
