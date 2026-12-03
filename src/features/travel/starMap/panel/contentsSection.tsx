import { useTranslation } from 'react-i18next';
import { Eyebrow } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { STALE_AFTER } from '@/esi/cache';
import { EVE_SCOUT_CACHE_MS, loadTheraConnections } from '@/lib/eveScout';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useAsyncLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { PlaceLink } from '@/features/entities/EntityLink';
import { loadSystemStations } from '@/features/places';
import { TRADE_HUBS } from '@/market/hubs';
import { loadIncursions } from '../../incursionsData';
import { panelListClassName } from './linkRow';
import type { PanelSectionProps } from './types';

export const order = 40;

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
          <ul className={panelListClassName}>
            {here.map((st) => (
              <li key={st.id} className="py-2 text-sm">
                <PlaceLink id={st.id}>{st.name}</PlaceLink>
                {st.services.length > 0 && (
                  <p className="mt-0.5 text-xs text-text-dim">
                    {st.services.map((sv) => t(`travel.starMap.nearest.service.${sv}`)).join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
