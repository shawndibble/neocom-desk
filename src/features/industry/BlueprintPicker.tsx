import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LiveStatus, SearchInput } from '@/components/ui';
import {
  focusRingInsetClassName,
  rowInteractiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { searchByProductName } from './blueprintCatalog';
import { findOwnedBlueprint } from './data';
import { loadInventionSourceBlueprints } from './inventionSources';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { IndustryActivityPill } from './IndustryActivityPill';
import type { CharacterBlueprint } from '@/esi/endpoints';

const MAX_RESULTS = 20;

interface BlueprintPickerProps {
  catalog: BlueprintCatalog;
  onPick: (entry: BlueprintCatalogEntry) => void;
  onPickInvention?: (entry: BlueprintCatalogEntry) => void;
  ownedBlueprints?: readonly CharacterBlueprint[];
  className?: string;
}

export function BlueprintPicker({
  catalog,
  onPick,
  onPickInvention,
  ownedBlueprints = [],
  className = '',
}: BlueprintPickerProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inventionName = (entry: BlueprintCatalogEntry) =>
    t('industry.invention.planName', { blueprint: entry.blueprint.name });

  const inventable = useKeyedLoad(
    onPickInvention ? 'invention-sources' : null,
    loadInventionSourceBlueprints
  ).data;
  const results = useMemo(
    () =>
      searchByProductName(catalog, query)
        .slice(0, MAX_RESULTS)
        .flatMap((entry) => [
          { entry, invention: false },
          ...(inventable?.has(entry.blueprintTypeID) ? [{ entry, invention: true }] : []),
        ]),
    [catalog, query, inventable]
  );

  return (
    <div className={className}>
      <SearchInput
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('industry.searchPlaceholder')}
        aria-label={t('industry.addPlan')}
      />
      <LiveStatus>
        {query.trim() !== '' && t('industry.addPlanResults', { count: results.length })}
      </LiveStatus>
      {results.length > 0 && (
        <ul className="mt-1 max-h-56 overflow-y-auto rounded-xs border border-line bg-panel">
          {results.map(({ entry, invention }) => (
            <li
              key={`${entry.blueprintTypeID}:${invention ? 'invention' : 'build'}`}
              className="border-b border-line last:border-b-0"
            >
              <button
                type="button"
                aria-label={
                  invention
                    ? t('industry.inventionLinks.searchLabel', { name: inventionName(entry) })
                    : undefined
                }
                onClick={() => {
                  if (invention) onPickInvention?.(entry);
                  else onPick(entry);
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className={`${tappableRowClassName} flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-xs ${rowInteractiveClassName} ${focusRingInsetClassName}`}
              >
                <span className="truncate">
                  {invention ? inventionName(entry) : entry.productName}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {!invention && findOwnedBlueprint(ownedBlueprints, entry.blueprintTypeID) && (
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-widest text-success">
                      {t('industry.blueprintOwned')}
                    </span>
                  )}
                  <IndustryActivityPill
                    activity={invention ? 'invention' : entry.blueprint.activity}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
