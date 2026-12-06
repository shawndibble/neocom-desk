import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { loadSystemStations } from '@/features/places';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';

export function StationsSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const load = useAsyncLoad(loadSystemStations);
  const stations = load.data?.get(systemId) ?? [];
  if (load.status === 'ready' && stations.length === 0) return null;
  return (
    <InfoSection title={t('placeInfo.stations')}>
      {load.status === 'failed' ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          {t('placeInfo.system.stationsFailed')}
          <Button size="sm" onClick={load.retry}>
            {t('common.retry')}
          </Button>
        </p>
      ) : (
        <ul className="space-y-2">
          {stations.map((station) => (
            <li key={station.id} className="text-sm">
              <PlaceLink id={station.id}>{station.name}</PlaceLink>
              {station.services.length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {station.services.map((service) => (
                    <Pill key={service}>{t(`travel.starMap.nearest.service.${service}`)}</Pill>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </InfoSection>
  );
}
