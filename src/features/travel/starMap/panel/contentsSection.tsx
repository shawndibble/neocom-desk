import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Disclosure } from '@/components/ui/Disclosure';
import { FilterChip } from '@/components/ui/FilterChip';
import { Pill } from '@/components/ui/Pill';
import { STALE_AFTER } from '@/esi/cache';
import {
  serviceCounts,
  stationsFoldedAtFirst,
  stationsOffering,
} from '@/engine/starMap/stationServices';
import { EVE_SCOUT_CACHE_MS, loadTheraConnections } from '@/lib/eveScout';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useAsyncLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { PlaceLink } from '@/features/entities/EntityLink';
import { STATION_SERVICES, loadSystemStations, type SystemStation } from '@/features/places';
import { TRADE_HUBS } from '@/market/hubs';
import type { StationServiceKey } from '@/sde/marketTypes';
import { loadIncursions } from '../../incursionsData';
import type { PanelSectionProps } from './types';

export const order = 40;

const PANEL = 'travel.starMap.panel';

function Stations({ stations }: { stations: readonly SystemStation[] }) {
  const { t } = useTranslation();
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const [only, setOnly] = useState<StationServiceKey | null>(null);
  const open = userOpen ?? !stationsFoldedAtFirst(stations.length);
  const counts = serviceCounts(stations, STATION_SERVICES);
  const countOf = (service: StationServiceKey) =>
    counts.find((c) => c.service === service)?.count ?? 0;
  const summary = [
    String(stations.length),
    countOf('clone') > 0 && t(`${PANEL}.stations.withCloneBay`, { count: countOf('clone') }),
    countOf('repair') > 0 && t(`${PANEL}.stations.withRepair`, { count: countOf('repair') }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Disclosure
      label={t(`${PANEL}.stations.title`)}
      trailing={summary}
      expanded={open}
      onToggle={() => setUserOpen(!open)}
    >
      {counts.length > 0 && (
        <div
          role="group"
          aria-label={t(`${PANEL}.stations.filter`)}
          className="flex flex-wrap gap-1.5 px-2.5 py-2"
        >
          {counts.map(({ service, count }) => (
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
      <ul className="divide-y divide-line px-2.5">
        {stationsOffering(stations, only).map((st) => (
          <li key={st.id} className="py-2 text-sm">
            <PlaceLink id={st.id}>{st.name}</PlaceLink>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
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
  return (
    <section className="space-y-2">
      {(hub || incursion || holeHubs.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {hub && <Pill>{t(`${PANEL}.tradeHub`)}</Pill>}
          {incursion && <Pill tone="warning">{t(`${PANEL}.incursion`)}</Pill>}
          {holeHubs.map((h) => (
            <Pill key={h}>{t(`${PANEL}.hole`, { hub: t(`travel.thera.hub.${h}`) })}</Pill>
          ))}
        </div>
      )}
      {stations.status === 'ready' &&
        (here.length === 0 ? (
          <p className="text-sm text-text-dim">{t(`${PANEL}.noStations`)}</p>
        ) : (
          <Stations key={id} stations={here} />
        ))}
    </section>
  );
}
