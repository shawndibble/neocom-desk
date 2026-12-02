import { useMemo, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { SearchInput } from '@/components/ui';
import {
  suggestionOptionClassName,
  suggestionPopupClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import type { StarMapModel } from '@/engine/starMap/model';
import { cx } from '@/lib/cx';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { rankedSearch } from '@/lib/rankedSearch';
import { useCombobox } from '@/lib/useCombobox';

const REGION_LIMIT = 3;
const SYSTEM_LIMIT = 6;

interface Hit {
  kind: 'region' | 'system';
  id: number;
  name: string;
  note: string;
  security: number | null;
}

export interface MapSearchProps {
  model: StarMapModel;
  onPickSystem: (systemId: number) => void;
  onPickRegion: (regionId: number) => void;
  className?: string;
}

export function MapSearch({ model, onPickSystem, onPickRegion, className }: MapSearchProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const hits = useMemo<Hit[]>(() => {
    if (trimmed === '') return [];
    const options = { primary: (i: { name: string }) => i.name, ignoreSeparators: true };
    const regions = rankedSearch(model.regions, trimmed, { ...options, limit: REGION_LIMIT });
    const systems = rankedSearch(model.systems, trimmed, { ...options, limit: SYSTEM_LIMIT });
    return [
      ...regions.map((r): Hit => ({
        kind: 'region',
        id: r.id,
        name: r.name,
        note: t('travel.starMap.search.region'),
        security: null,
      })),
      ...systems.map((s): Hit => ({
        kind: 'system',
        id: s.id,
        name: s.name,
        note: model.regionName(s.regionId),
        security: s.security,
      })),
    ];
  }, [model, trimmed, t]);
  const combo = useCombobox({ count: hits.length, open: hits.length > 0 });
  const label = t('travel.starMap.search.label');

  function choose(hit: Hit) {
    setQuery('');
    combo.reset();
    if (hit.kind === 'region') onPickRegion(hit.id);
    else onPickSystem(hit.id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (combo.handleNavKey(event)) return;
    if (event.key === 'Escape' && query !== '') {
      event.preventDefault();
      setQuery('');
      combo.reset();
    } else if (isEnterCommit(event)) {
      const pick = hits[combo.highlight ?? 0];
      if (pick) {
        event.preventDefault();
        choose(pick);
      }
    }
  }

  return (
    <div className={cx('relative', className)}>
      <SearchInput
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          combo.reset();
        }}
        onKeyDown={onKeyDown}
        placeholder={label}
        aria-label={label}
        {...combo.inputProps}
      />
      {trimmed !== '' && hits.length === 0 && (
        <p
          className={cx(
            'absolute inset-x-0 top-full z-20 mt-1 flex items-center rounded-xs border border-line-bright bg-panel px-3 text-text-dim shadow-lg',
            tappableRowClassName
          )}
        >
          {t('travel.starMap.search.noMatch')}
        </p>
      )}
      {hits.length > 0 && (
        <ul {...combo.listboxProps} aria-label={label} className={suggestionPopupClassName}>
          {hits.map((hit, index) => (
            <li
              key={`${hit.kind}:${hit.id}`}
              {...combo.optionProps(index)}
              className={suggestionOptionClassName(index === combo.activeIndex)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(hit)}
            >
              <span className="min-w-0 truncate">{hit.name}</span>
              {hit.security !== null && <SecurityStatus security={hit.security} className="ml-1" />}
              <span className="ml-auto shrink-0 pl-2 text-xs text-text-dim">{hit.note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
