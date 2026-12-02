import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { DemandMark } from '@/features/market/DemandMark';
import type { UnsteadyDemand } from '@/features/market/unsteadyDemand';

export function IskPerDayCell({
  value,
  unsteady,
}: {
  value: number;
  unsteady: UnsteadyDemand | null;
}) {
  const { t } = useTranslation();
  if (!unsteady) return <IskAmount value={value} decimals={0} />;
  return (
    <span className="inline-flex flex-col items-end">
      <IskAmount value={value} decimals={0} />
      <span className="inline-flex items-center gap-1.5 text-xs text-text-dim">
        <DemandMark demand={unsteady.demand} daysWithTrades={unsteady.daysWithTrades} />
        {t(`market.hauling.demand.${unsteady.demand}`)}
      </span>
    </span>
  );
}
