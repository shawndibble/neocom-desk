import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldError, NativeSelect, SegmentedControl, Spinner, TextInput } from '@/components/ui';
import { formatIsk } from '@/lib/isk';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import type { LootBasis, LootPricing } from './useLootPricing';

export function LootPriceFields({
  pricing,
  statusId,
  onBasisChange,
}: {
  pricing: LootPricing;
  statusId?: string;
  onBasisChange?: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const { outcome, unpriced, percentValid } = pricing;
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-text-dim">
            {t('communities.payouts.compose.hub')}
          </span>
          <NativeSelect
            size="sm"
            value={pricing.hub.id}
            onChange={(e) => pricing.setHubPick(e.target.value as TradeHub['id'])}
          >
            {TRADE_HUBS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.systemName}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-text-dim">
            {t('communities.payouts.compose.percent')}
          </span>
          <TextInput
            size="sm"
            inputMode="decimal"
            aria-invalid={!percentValid || undefined}
            aria-describedby={!percentValid ? `${id}-percent-error` : undefined}
            className="w-20 text-right"
            value={pricing.percentText}
            onChange={(e) => pricing.setPercentPick(e.target.value)}
          />
          {!percentValid && (
            <FieldError id={`${id}-percent-error`} className="block text-xs">
              {t('communities.payouts.compose.percentInvalid')}
            </FieldError>
          )}
        </label>
        <SegmentedControl<LootBasis>
          size="sm"
          label={t('communities.payouts.compose.basis')}
          value={pricing.basis}
          onChange={(next) => {
            pricing.setBasis(next);
            onBasisChange?.();
          }}
          options={[
            { value: 'buy', label: t('communities.payouts.compose.basisBuy') },
            { value: 'sell', label: t('communities.payouts.compose.basisSell') },
          ]}
        />
      </div>
      <div id={statusId} className="space-y-1 text-xs" role="status">
        {pricing.pricing && (
          <Spinner size="sm" showLabel label={t('communities.payouts.compose.pricing')} />
        )}
        {pricing.failed && (
          <p role="alert" className="text-danger">
            {t('communities.payouts.compose.priceFailed')}
          </p>
        )}
        {outcome?.pricesUnreachable && (
          <p className="text-warning">{t('communities.payouts.compose.pricesUnreachable')}</p>
        )}
        {outcome && !outcome.pricesUnreachable && (
          <p className="text-sm font-medium tabular-nums">
            {t('communities.payouts.compose.pileValue', { isk: formatIsk(pricing.pile) })}
          </p>
        )}
        {unpriced.length > 0 && (
          <p className="break-words text-warning">
            {t('communities.payouts.compose.notCounted', { names: unpriced.join(', ') })}
          </p>
        )}
      </div>
    </>
  );
}
