import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { FilterChip } from '@/components/ui/FilterChip';
import { loadSystemStations, STATION_SERVICES } from '@/features/places';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { StationServiceKey } from '@/sde/marketTypes';
import { PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';

const COLLAPSED_ROWS = 6;

function withoutSystemName(stationName: string, systemName: string): string {
  return stationName.startsWith(`${systemName} `)
    ? stationName.slice(systemName.length + 1)
    : stationName;
}

export function StationsSection({
  systemId,
  systemName,
}: {
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  const load = useAsyncLoad(loadSystemStations);
  const [picked, setPicked] = useState<readonly StationServiceKey[]>([]);
  const [expanded, setExpanded] = useState(false);
  const stations = useMemo(() => load.data?.get(systemId) ?? [], [load.data, systemId]);
  const shown = useMemo(
    () => stations.filter((s) => picked.every((service) => s.services.includes(service))),
    [stations, picked]
  );
  if (load.status === 'ready' && stations.length === 0) return null;
  const toggle = (service: StationServiceKey) =>
    setPicked((current) =>
      current.includes(service) ? current.filter((s) => s !== service) : [...current, service]
    );
  const rows = expanded ? shown : shown.slice(0, COLLAPSED_ROWS);
  return (
    <InfoSection title={t('placeInfo.stations')} meta={stations.length || undefined}>
      {load.status === 'failed' ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          {t('placeInfo.system.stationsFailed')}
          <Button size="sm" onClick={load.retry}>
            {t('common.retry')}
          </Button>
        </p>
      ) : (
        <>
          <div
            role="group"
            aria-label={t('placeInfo.system.filterServices')}
            className="mb-2 flex flex-wrap gap-1.5"
          >
            {STATION_SERVICES.map((service) => {
              const count = stations.filter((s) => s.services.includes(service)).length;
              return (
                <FilterChip
                  key={service}
                  label={t(`travel.starMap.nearest.service.${service}`)}
                  count={count}
                  selected={picked.includes(service)}
                  disabled={count === 0 && !picked.includes(service)}
                  onToggle={() => toggle(service)}
                />
              );
            })}
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-text-dim">{t('placeInfo.system.noStationsWithServices')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {rows.map((station) => (
                <li key={station.id}>
                  <PlaceLink id={station.id}>
                    {withoutSystemName(station.name, systemName)}
                  </PlaceLink>
                </li>
              ))}
            </ul>
          )}
          {shown.length > COLLAPSED_ROWS && (
            <Button size="sm" className="mt-2" onClick={() => setExpanded((v) => !v)}>
              {expanded
                ? t('placeInfo.system.showFewerStations')
                : t('placeInfo.system.showAllStations', { count: shown.length })}
            </Button>
          )}
        </>
      )}
    </InfoSection>
  );
}
