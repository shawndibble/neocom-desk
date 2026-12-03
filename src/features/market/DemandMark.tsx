import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import type { DemandKind } from '@/engine/market/haulingMarket';

const DEMAND_MARK: Record<DemandKind, string> = {
  'most-days': 'rounded-full bg-success',
  bursts: 'rounded-full border-2 border-warning',
  rarely: 'rounded-[1px] bg-danger',
};

export function DemandMark({
  demand,
  daysWithTrades,
}: {
  demand: DemandKind;
  daysWithTrades: number;
}) {
  const { t } = useTranslation();
  const days = t('market.hauling.demandDays', { count: daysWithTrades });
  return (
    <Tooltip content={days}>
      <span
        tabIndex={0}
        role="img"
        aria-label={days}
        className={`size-2 shrink-0 ${DEMAND_MARK[demand]} ${focusRingClassName}`}
      />
    </Tooltip>
  );
}
