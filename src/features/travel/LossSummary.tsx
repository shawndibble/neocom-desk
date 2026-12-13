import { useTranslation } from 'react-i18next';
import { LiveNote, Spinner } from '@/components/ui';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { formatIsk } from '@/lib/isk';
import type { KillmailDetail } from '@/lib/zkillboard';
import { useNetLoss, type LossPricing, type NetLossState } from './useNetLoss';

interface LossSummaryProps {
  detail: KillmailDetail;
  zkbValue: number | null;
  pricing?: LossPricing;
}

export function LossSummary({ detail, zkbValue, pricing }: LossSummaryProps) {
  return <LossBreakdown state={useNetLoss(detail, zkbValue, pricing)} />;
}

export function LossBreakdown({ state }: { state: NetLossState }) {
  const { t } = useTranslation();
  const { loss, pricesFailed, isOwnLoss, payout, zkbValue, pricing } = state;
  const { hub, percent } = pricing;

  if (pricesFailed) {
    return (
      <LiveNote className="text-xs text-warning">
        {t('travel.pilot.recent.lossSummary.pricesFailed')}
      </LiveNote>
    );
  }
  if (loss === null) {
    return (
      <Spinner
        size="sm"
        showLabel
        label={t('travel.pilot.recent.lossSummary.loading')}
        className="text-xs"
      />
    );
  }

  const row = (label: string, value: string, strong = false) => (
    <div className="flex justify-between gap-4">
      <dt className="text-text-dim">{label}</dt>
      <dd className={strong ? 'font-semibold text-text tabular-nums' : 'text-text tabular-nums'}>
        {value}
      </dd>
    </div>
  );
  return (
    <section aria-label={t('travel.pilot.recent.lossSummary.title')} className="space-y-1 text-xs">
      <h4 className="font-semibold tracking-widest text-text-dim uppercase">
        {t(
          percent === DEFAULT_PRICE_PERCENT
            ? 'travel.pilot.recent.lossSummary.heading'
            : 'travel.pilot.recent.lossSummary.headingPercent',
          { hub: hub.systemName, percent }
        )}
      </h4>
      <dl className="max-w-sm space-y-0.5">
        {row(t('travel.pilot.recent.lossSummary.hull'), formatIsk(loss.hull))}
        {row(t('travel.pilot.recent.lossSummary.fitted'), formatIsk(loss.fitted))}
        {row(t('travel.pilot.recent.lossSummary.cargo'), formatIsk(loss.cargo))}
        {row(t('travel.pilot.recent.lossSummary.lost'), formatIsk(loss.lost), true)}
        {isOwnLoss &&
          row(
            t(
              loss.insurance?.estimate
                ? 'travel.pilot.recent.lossSummary.insuranceEstimate'
                : 'travel.pilot.recent.lossSummary.insurance'
            ),
            payout.state === 'loading'
              ? '…'
              : loss.insurance
                ? `−${formatIsk(loss.insurance.amount)}`
                : '—'
          )}
        {isOwnLoss &&
          payout.state === 'done' &&
          row(t('travel.pilot.recent.lossSummary.net'), formatIsk(loss.net), true)}
      </dl>
      {loss.dropped > 0 && (
        <p className="text-text-dim">
          {t('travel.pilot.recent.lossSummary.dropped', { value: formatIsk(loss.dropped) })}
        </p>
      )}
      {loss.unpricedTypes.length > 0 && (
        <p className="text-warning">
          {t('travel.pilot.recent.lossSummary.unpriced', { count: loss.unpricedTypes.length })}
        </p>
      )}
      {loss.abyssalItems > 0 && (
        <p className="text-warning">
          {t('travel.pilot.recent.lossSummary.abyssal', { count: loss.abyssalItems })}
        </p>
      )}
      {zkbValue !== null && (
        <p className="text-text-dim">
          {t('travel.pilot.recent.lossSummary.zkb', { value: formatIsk(zkbValue) })}
        </p>
      )}
    </section>
  );
}
