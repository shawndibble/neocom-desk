import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { PlanetType } from '@/esi/endpoints';
import { loadSystemStations } from '@/features/places';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPiSystemPlanets } from '@/sde/loadSde';
import { PlaceLink } from './EntityLink';

export function SystemInfoRows({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const planetsLoad = useAsyncLoad(loadPiSystemPlanets);
  const stationsLoad = useAsyncLoad(loadSystemStations);
  const planets = planetsLoad.data?.[systemId];
  const stations = stationsLoad.data?.get(systemId) ?? [];
  const failed = [planetsLoad, stationsLoad].filter((load) => load.status === 'failed');
  const planetCounts = Object.entries(planets ?? {}) as [PlanetType, number][];
  return (
    <>
      {failed.length > 0 && (
        <>
          <dt className="text-text-dim">{t('placeInfo.notLoaded')}</dt>
          <dd role="alert" className="flex flex-wrap items-center gap-2">
            {t('placeInfo.contentsFailed')}
            <Button size="sm" onClick={() => failed.forEach((load) => load.retry())}>
              {t('common.retry')}
            </Button>
          </dd>
        </>
      )}
      {planetCounts.length > 0 && (
        <>
          <dt className="text-text-dim">{t('placeInfo.planets')}</dt>
          <dd>
            {planetCounts
              .map(([type, count]) =>
                t('placeInfo.planetCount', { type: t(`pi.planetType.${type}`), count })
              )
              .join(' · ')}
          </dd>
        </>
      )}
      {stations.length > 0 && (
        <>
          <dt className="text-text-dim">{t('placeInfo.stations')}</dt>
          <dd>
            <ul className="space-y-0.5">
              {stations.map((s) => (
                <li key={s.id}>
                  <PlaceLink id={s.id}>{s.name}</PlaceLink>
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}
    </>
  );
}
