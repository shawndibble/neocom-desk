import { useTranslation } from 'react-i18next';
import { formatIsk } from '@/lib/isk';
import type { ContractsSummary } from './contractsSummary';

export function ContractsSummaryRow({ summary }: { summary: ContractsSummary }) {
  const { t } = useTranslation();
  return (
    <div className="border-b border-line px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs tabular-nums">
        <span className="text-text-dim">
          {t('contracts.summaryOutstanding', { count: summary.outstanding })}
        </span>
        <span>
          {t('contracts.summaryToReceive')}{' '}
          <span className="text-isk-pos">{formatIsk(summary.toReceive)}</span>
        </span>
        <span>
          {t('contracts.summaryToPay')}{' '}
          <span className="text-isk-neg">{formatIsk(summary.toPay)}</span>
        </span>
        <span>
          {t('contracts.summaryCollateral')} <span>{formatIsk(summary.collateralLocked)}</span>
        </span>
      </div>
    </div>
  );
}
