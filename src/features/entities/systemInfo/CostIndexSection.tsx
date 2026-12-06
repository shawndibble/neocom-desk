import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { securityBand } from '@/engine/securityStatus';
import { formatCostIndex } from '@/features/industry/format';
import { loadSystemCostIndices } from '@/features/industry/marketData';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { InfoSection } from './InfoSection';
import { NO_DATA, StatTile } from './StatTile';

export function CostIndexSection({
  systemId,
  security,
}: {
  systemId: number;
  security: number | null;
}) {
  const { t } = useTranslation();
  const read = useCallback(
    () =>
      Promise.all([loadSystemCostIndices('manufacturing'), loadSystemCostIndices('reaction')]).then(
        ([manufacturing, reaction]) => ({
          manufacturing: manufacturing?.get(systemId),
          reaction: reaction?.get(systemId),
        })
      ),
    [systemId]
  );
  const indices = useKeyedLoad(String(systemId), read);
  if (indices.status === 'failed') return null;
  const highsec = security !== null && securityBand(security) === 'highsec';
  const show = (index: number | undefined) =>
    index === undefined ? NO_DATA : formatCostIndex(index);
  return (
    <InfoSection title={t('placeInfo.system.costIndex')}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile
          label={t('placeInfo.system.manufacturing')}
          value={show(indices.data?.manufacturing)}
        />
        <StatTile
          label={t('placeInfo.system.reactions')}
          value={highsec ? NO_DATA : show(indices.data?.reaction)}
          sub={highsec ? t('placeInfo.system.noReactionsHighsec') : undefined}
        />
      </div>
    </InfoSection>
  );
}
