import { useTranslation } from 'react-i18next';
import { Eyebrow, Spinner, textActionClassName } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/useNow';
import type { LayerData, LegendEntry, MapLayer } from './layers/types';
import { FAINT_DOT } from './layers/plain';
import { useStarMap } from './starMapContext';

function Swatch({ entry, hollow = false }: { entry: LegendEntry; hollow?: boolean }) {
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
          ring || hollow || color === null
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
        disabled={filter.hidden.size === 0}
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
  entryKey,
  filter,
}: {
  entry: LegendEntry;
  entryKey: string;
  filter: LegendFilter;
}) {
  const shown = !filter.hidden.has(entryKey);
  const toggle = () => {
    const next = new Set(filter.hidden);
    if (shown) next.add(entryKey);
    else next.delete(entryKey);
    filter.onHiddenChange(next);
  };
  return (
    <button
      type="button"
      aria-pressed={shown}
      onClick={toggle}
      className={cx(
        'inline-flex min-h-9 items-center rounded-xs hover:text-text md:min-h-0',
        interactiveClassName,
        focusRingClassName,
        !shown && 'opacity-50'
      )}
    >
      <Swatch entry={entry} hollow={!shown} />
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
  const toggleable = filter && layer.legendKey ? filter : null;
  const keys = toggleable ? entries.flatMap((e) => (e.key ? [e.key] : [])) : [];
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
        {toggleable && keys.length > 0 && <FilterActions keys={keys} filter={toggleable} />}
      </div>
      {entries.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-text-dim">
          {entries.map((entry, i) =>
            toggleable && entry.key ? (
              <ToggleSwatch
                key={entry.key}
                entry={entry}
                entryKey={entry.key}
                filter={toggleable}
              />
            ) : (
              <Swatch key={entry.key ?? `${entry.label}-${i}`} entry={entry} />
            )
          )}
        </div>
      )}
      {extras.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 text-text-dim">
          {extras.map((entry, i) => (
            <Swatch key={`${entry.label}-${i}`} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
