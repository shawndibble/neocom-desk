import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';
import { SetDestinationButton } from '@/features/market/SetDestinationButton';
import { useAvoidSystem } from '@/features/route/useAvoidSystem';

export function SystemActions({ systemId, name }: { systemId: number; name: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAvoided, toggle } = useAvoidSystem(systemId);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SetDestinationButton locationId={systemId} placeName={name} />
      <Button
        size="sm"
        aria-label={t('placeInfo.system.showOnMapName', { system: name })}
        onClick={() => navigate(`/travel/map?system=${systemId}`)}
      >
        {t('placeInfo.system.showOnMap')}
      </Button>
      <Button
        size="sm"
        variant={isAvoided ? 'danger' : 'ghost'}
        aria-pressed={isAvoided}
        aria-label={t('travel.starMap.panel.avoidName', { system: name })}
        onClick={toggle}
      >
        {t(isAvoided ? 'travel.starMap.panel.avoided' : 'travel.starMap.panel.avoid')}
      </Button>
    </div>
  );
}
