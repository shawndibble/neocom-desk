import { useTranslation } from 'react-i18next';
import type { PlanetType } from '@/esi/endpoints';
import { loadSystemStations } from '@/features/places/systemStations';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPiSystemPlanets } from '@/sde/loadSde';
import { PlaceLink } from './EntityLink';

export function SystemInfoRows({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const planets = useAsyncLoad(loadPiSystemPlanets).data?.[systemId];
  const stations = useAsyncLoad(loadSystemStations).data?.get(systemId) ?? [];
  const planetCounts = Object.entries(planets ?? {}) as [PlanetType, number][];
  return (
    <>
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
