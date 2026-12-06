import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { useCurrentSystem, useJumpRangeFilter } from '@/features/route/currentSystem';
import { YoursHereFold } from '@/features/travel/starMap/panel/yoursHereSection';
import { PlaceLink } from '../EntityLink';
import { ActivitySection } from './ActivitySection';
import { CostIndexSection } from './CostIndexSection';
import { NeighboursSection } from './NeighboursSection';
import { PlanetsSection } from './PlanetsSection';
import { RecentKillsSection } from './RecentKillsSection';
import { StationsSection } from './StationsSection';
import { StructuresSection } from './StructuresSection';
import { PvpProfileSection } from './PvpProfileSection';
import { PatternSection } from './PatternSection';
import { SystemActions } from './SystemActions';
import { useSystemPlace } from './useSystemPlace';

function JumpsFromYou({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const current = useCurrentSystem();
  const { jumps, jumpsStatus } = useJumpRangeFilter(current, 'any');
  if (jumpsStatus !== 'ready') return null;
  const away = jumps?.get(systemId);
  return (
    <>
      {' · '}
      {away === undefined
        ? t('travel.starMap.panel.noRoute')
        : away === 0
          ? t('travel.starMap.panel.here')
          : t('travel.starMap.nearest.jumps', { count: away })}
    </>
  );
}

export function SystemInfoBody({
  systemId,
  security,
  regionId,
  regionName,
  systemName,
  signedIn,
}: {
  systemId: number;
  security: number | null;
  regionId: number | null | undefined;
  regionName: string | null | undefined;
  systemName: string;
  signedIn: boolean;
}) {
  const { t } = useTranslation();
  const place = useSystemPlace(systemId);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-text-dim">
          {security != null && <SecurityStatus security={security} />}
          {regionId != null && regionName && (
            <>
              {security != null && ' · '}
              <PlaceLink id={regionId}>{regionName}</PlaceLink>
            </>
          )}
          {place.constellation && ` · ${place.constellation}`}
          {place.sovereignty &&
            ` · ${t('placeInfo.system.heldBy', { alliance: place.sovereignty })}`}
          {signedIn && <JumpsFromYou systemId={systemId} />}
        </p>
        <SystemActions systemId={systemId} name={systemName} />
      </div>
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-4">
          <ActivitySection systemId={systemId} />
          <NeighboursSection systemId={systemId} />
          <PlanetsSection systemId={systemId} />
        </div>
        <div className="space-y-4">
          <StationsSection systemId={systemId} systemName={systemName} />
          <StructuresSection systemId={systemId} systemName={systemName} />
          {signedIn && (
            <div className="border-t border-line pt-3" aria-label={t('placeInfo.system.yours')}>
              <YoursHereFold systemId={systemId} />
            </div>
          )}
          <CostIndexSection systemId={systemId} security={security} />
        </div>
        <div className="space-y-4 md:col-span-2 lg:col-span-1">
          <PvpProfileSection systemId={systemId} />
          <PatternSection systemId={systemId} />
          <RecentKillsSection systemId={systemId} />
        </div>
      </div>
    </div>
  );
}
