import { useTranslation } from 'react-i18next';
import type { PlanetType } from '@/esi/endpoints';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPiSystemPlanets } from '@/sde/loadSde';
import { InfoSection } from './InfoSection';

export function PlanetsSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const planets = useAsyncLoad(loadPiSystemPlanets).data?.[systemId];
  const counts = Object.entries(planets ?? {}) as [PlanetType, number][];
  if (counts.length === 0) return null;
  return (
    <InfoSection title={t('placeInfo.planets')}>
      <p className="text-sm">
        {counts
          .map(([type, count]) =>
            t('placeInfo.planetCount', { type: t(`pi.planetType.${type}`), count })
          )
          .join(' · ')}
      </p>
    </InfoSection>
  );
}
