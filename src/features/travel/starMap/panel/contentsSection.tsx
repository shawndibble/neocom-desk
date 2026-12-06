import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { Disclosure } from '@/components/ui/Disclosure';
import { FilterChip } from '@/components/ui/FilterChip';
import { Pill } from '@/components/ui/Pill';
import { STALE_AFTER } from '@/esi/cache';
import { serviceCounts, stationsOffering } from '@/engine/starMap/stationServices';
import { EVE_SCOUT_CACHE_MS, loadTheraConnections } from '@/lib/eveScout';
import { MINUTE_MS } from '@/lib/age';
import { formatNumber } from '@/lib/numberLocale';
import { useTicker } from '@/lib/ticker';
import { useAsyncLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { PlaceLink } from '@/features/entities/EntityLink';
import { useDockPlaces } from '@/features/route/routeDocks';
import type { DockPlace } from '@/engine/route/docks';
import { STATION_SERVICES, loadSystemStations, type SystemStation } from '@/features/places';
import { TRADE_HUBS } from '@/market/hubs';
import type { StationServiceKey } from '@/sde/marketTypes';
import { loadIncursions } from '../../incursionsData';
import { foldListClassName } from './panelStyles';
import type { PanelSectionProps } from './types';

export const order = 40;

const STATIONS_FOLD_AFTER = 5;

function Stations({ stations }: { stations: readonly SystemStation[] }) {
  const { t } = useTranslation();
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const [only, setOnly] = useState<StationServiceKey | null>(null);
  const open = userOpen ?? stations.length <= STATIONS_FOLD_AFTER;
  const counts = serviceCounts(stations, STATION_SERVICES);
  const clone = counts.get('clone') ?? 0;
  const repair = counts.get('repair') ?? 0;
  const summary = [
    formatNumber(stations.length),
    clone > 0 && t('travel.starMap.panel.stations.withCloneBay', { count: clone }),
    repair > 0 && t('travel.starMap.panel.stations.withRepair', { count: repair }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Disclosure
      label={t('travel.starMap.panel.stations.title')}
      trailing={summary}
      expanded={open}
      onToggle={() => setUserOpen(!open)}
    >
      {counts.size > 0 && (
        <div
          role="group"
          aria-label={t('travel.starMap.panel.stations.filter')}
          className="flex flex-wrap gap-1.5 px-2.5 py-2"
        >
          {[...counts].map(([service, count]) => (
            <FilterChip
              key={service}
              label={t(`travel.starMap.nearest.service.${service}`)}
              count={count}
              selected={only === service}
              onToggle={() => setOnly(only === service ? null : service)}
            />
          ))}
        </div>
      )}
      <ul className={foldListClassName}>
        {stationsOffering(stations, only).map((st) => (
          <li key={st.id} className="py-2 text-sm">
            <PlaceLink id={st.id}>{st.name}</PlaceLink>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

type StructurePlace = Extract<DockPlace, { kind: 'structure' }>;

function Structures({ structures }: { structures: readonly StructurePlace[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(structures.length <= STATIONS_FOLD_AFTER);
  return (
    <Disclosure
      label={t('travel.starMap.panel.structures.title')}
      trailing={formatNumber(structures.length)}
      expanded={open}
      onToggle={() => setOpen(!open)}
    >
      <ul className={foldListClassName}>
        {structures.map((st) => (
          <li key={st.id} className="flex items-baseline justify-between gap-2 py-2 text-sm">
            <PlaceLink id={st.id}>{st.name || t('travel.dock.unnamedStructure')}</PlaceLink>
            <span className="shrink-0 text-xs text-text-dim">
              {t(`travel.starMap.panel.structures.${st.source}`)}
            </span>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

function knownStructures(places: readonly DockPlace[], systemId: number): StructurePlace[] {
  const seen = new Set<number>();
  return places.filter((place): place is StructurePlace => {
    if (place.kind !== 'structure' || place.systemId !== systemId || seen.has(place.id))
      return false;
    seen.add(place.id);
    return true;
  });
}

export default function ContentsSection({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const stations = useAsyncLoad(loadSystemStations);
  const incursions = useWindowedLoad('incursions', loadIncursions, STALE_AFTER.default).data;
  const holes = useWindowedLoad('thera', loadTheraConnections, EVE_SCOUT_CACHE_MS).data;
  const now = useTicker(MINUTE_MS);
  const id = system.id;
  const hub = TRADE_HUBS.some((h) => h.systemId === id);
  const incursion = incursions?.entries.some((e) => e.infested_solar_systems.includes(id));
  const holeHubs =
    holes?.kind === 'ok'
      ? [
          ...new Set(
            holes.connections
              .filter((c) => c.exitSystemId === id && c.expiresAt > now)
              .map((c) => c.hub)
          ),
        ]
      : [];
  const here = stations.data?.get(id) ?? [];
  const places = useDockPlaces(true).data;
  const structures = places ? knownStructures(places.places, id) : [];
  return (
    <section className="space-y-2">
      {(hub || incursion || holeHubs.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {hub && <Pill>{t('travel.starMap.panel.tradeHub')}</Pill>}
          {incursion && <Pill tone="warning">{t('travel.starMap.panel.incursion')}</Pill>}
          {holeHubs.map((h) => (
            <Pill key={h}>
              {t('travel.starMap.panel.hole', { hub: t(`travel.thera.hub.${h}`) })}
            </Pill>
          ))}
        </div>
      )}
      {stations.status === 'failed' && (
        <div className="flex items-center gap-2 text-sm">
          <InlineError>{t('travel.starMap.panel.stationsFailed')}</InlineError>
          <Button size="sm" onClick={stations.retry}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {stations.status === 'ready' &&
        (here.length === 0 ? (
          <p className="text-sm text-text-dim">{t('travel.starMap.panel.noStations')}</p>
        ) : (
          <Stations key={id} stations={here} />
        ))}
      {structures.length > 0 && <Structures key={id} structures={structures} />}
    </section>
  );
}
