import { useTranslation } from 'react-i18next';
import { Eyebrow } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { stationsWithService } from '@/engine/starMap/nearest';
import { STALE_AFTER } from '@/esi/cache';
import { EVE_SCOUT_CACHE_MS, loadTheraConnections } from '@/lib/eveScout';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useAsyncLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { TRADE_HUBS } from '@/market/hubs';
import { loadNpcStations, loadStationServices } from '@/sde/loadMarketSde';
import type { StationServiceKey } from '@/sde/marketTypes';
import { loadIncursions } from '../../incursionsData';
import { STATION_SERVICES } from '../nearest/loadNearest';
import type { PanelSectionProps } from './types';

export const order = 40;

interface Station {
  id: number;
  name: string;
  services: StationServiceKey[];
}

let stationsPromise: Promise<ReadonlyMap<number, Station[]>> | null = null;

function loadSystemStations(): Promise<ReadonlyMap<number, Station[]>> {
  stationsPromise ??= Promise.all([loadStationServices(), loadNpcStations()])
    .then(([data, npc]) => {
      const services = new Map<number, StationServiceKey[]>();
      for (const service of STATION_SERVICES)
        for (const { stationId } of stationsWithService(data, service))
          services.set(stationId, [...(services.get(stationId) ?? []), service]);
      const bySystem = new Map<number, Station[]>();
      for (const s of npc)
        bySystem.set(s.systemId, [
          ...(bySystem.get(s.systemId) ?? []),
          { id: s.id, name: s.name, services: services.get(s.id) ?? [] },
        ]);
      return bySystem;
    })
    .catch((err: unknown) => {
      stationsPromise = null;
      throw err;
    });
  return stationsPromise;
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
    <section className="space-y-1.5">
      <Eyebrow>{t('travel.starMap.panel.inThisSystem')}</Eyebrow>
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
      {stations.status === 'ready' &&
        (here.length === 0 ? (
          <p className="text-sm text-text-dim">{t('travel.starMap.panel.noStations')}</p>
        ) : (
          <ul className="space-y-2">
            {here.map((st) => (
              <li key={st.id} className="text-sm">
                {st.name}
                {st.services.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {st.services.map((sv) => (
                      <Pill key={sv}>{t(`travel.starMap.nearest.service.${sv}`)}</Pill>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
