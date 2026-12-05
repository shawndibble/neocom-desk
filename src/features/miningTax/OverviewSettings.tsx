import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { Checkbox, Field, Fields, SegmentedControl } from '@/components/ui';
import { popoverValueClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { HubMenu } from '@/features/market/HubMenu';
import { RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import type { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { cx } from '@/lib/cx';
import { basisSummary } from './basisLabel';
import type { ValueBasis } from './overviewView';
import { MINING_YIELD_RANGES, type MiningYieldRange } from '@/engine/miningTax/yieldRange';
import { PRICES_FROM, type PricesFrom } from '@/engine/miningTax/priceBasis';
import { REFINE_BASES, type RefineBasis } from '@/engine/market/appraisal';
import { CHART_METRICS, type ChartMetric } from './chartMetricPref';

interface RangeControlProps {
  value: MiningYieldRange;
  onChange: (range: MiningYieldRange) => void;
  fill?: boolean;
}

export function RangeControl({ value, onChange, fill = false }: RangeControlProps) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('miningTax.overview.dateRangeStat')}
      options={MINING_YIELD_RANGES.map((range) => ({
        value: range,
        label: t(`miningTax.overview.range.${range}`),
      }))}
      value={value}
      onChange={onChange}
      fill={fill}
      uppercase={false}
    />
  );
}

interface ChartMetricControlProps {
  value: ChartMetric;
  onChange: (metric: ChartMetric) => void;
  fill?: boolean;
}

export function ChartMetricControl({ value, onChange, fill = false }: ChartMetricControlProps) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('miningTax.overview.chartMetric.title')}
      options={CHART_METRICS.map((metric) => ({
        value: metric,
        label: t(`miningTax.overview.chartMetric.${metric}Option`),
      }))}
      value={value}
      onChange={onChange}
      fill={fill}
      uppercase={false}
    />
  );
}

interface ValueOnControlProps {
  value: RefineBasis;
  onChange: (valueOn: RefineBasis) => void;
  fill?: boolean;
}

export function ValueOnControl({ value, onChange, fill = false }: ValueOnControlProps) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('miningTax.overview.basis.valueOnLabel')}
      options={REFINE_BASES.map((basis) => ({
        value: basis,
        label: t(`miningTax.overview.basis.${basis}Option`),
      }))}
      value={value}
      onChange={onChange}
      fill={fill}
    />
  );
}

interface PricesFromControlProps {
  value: PricesFrom;
  onChange: (pricesFrom: PricesFrom) => void;
}

export function PricesFromControl({ value, onChange }: PricesFromControlProps) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('miningTax.overview.basis.pricesFromLabel')}
      options={PRICES_FROM.map((source) => ({
        value: source,
        label: t(`miningTax.overview.basis.${source}Option`),
      }))}
      value={value}
      onChange={onChange}
      uppercase={false}
    />
  );
}

interface ShowRefiningToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
}

export function ShowRefiningToggle({ value, onChange }: ShowRefiningToggleProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold md:min-h-0">
        <Checkbox checked={value} onChange={() => onChange(!value)} />
        {t('miningTax.overview.showRefiningLabel')}
      </label>
      <p className="text-xs text-text-dim">{t('miningTax.overview.showRefiningHint')}</p>
    </div>
  );
}

export function HubReadout({ basis, suffix }: { basis: ValueBasis; suffix?: string }) {
  const { t } = useTranslation();
  return (
    <p className="text-xs text-text-dim">
      <span className={eyebrowClassName}>{t('miningTax.overview.basis.pricedAt')}</span>{' '}
      <HubMenu
        area="mining"
        side={basis.valueOn === 'sell' ? 'sell' : 'buy'}
        triggerClassName={cx(popoverValueClassName, 'inline-flex min-h-6 items-baseline')}
        triggerLabel={t('miningTax.overview.basis.hubMenuLabel', { hub: basis.hubName })}
      >
        {t('miningTax.overview.basis.hubReadout', { hub: basis.hubName, percent: basis.percent })}
      </HubMenu>{' '}
      {basisSummary(t, basis)}
      {suffix && ` · ${suffix}`}
    </p>
  );
}

interface OverviewSettingsBodyProps {
  modeControls: ReactNode;
  pricesFrom: PricesFrom;
  onPricesFrom: (pricesFrom: PricesFrom) => void;
  showRefining: boolean;
  onShowRefining: (value: boolean) => void;
  refining: ReturnType<typeof useRefiningSetup>;
}

export function OverviewSettingsBody({
  modeControls,
  pricesFrom,
  onPricesFrom,
  showRefining,
  onShowRefining,
  refining,
}: OverviewSettingsBodyProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      {modeControls && <div className="space-y-2">{modeControls}</div>}
      <Fields variant="form">
        <Field
          label={t('miningTax.overview.basis.pricesFromLabel')}
          note={t('miningTax.overview.basis.pricesFromHint')}
        >
          <PricesFromControl value={pricesFrom} onChange={onPricesFrom} />
        </Field>
      </Fields>
      <ShowRefiningToggle value={showRefining} onChange={onShowRefining} />
      {showRefining && (
        <Fields variant="form">
          <RefiningSetupFields refining={refining} />
        </Fields>
      )}
    </div>
  );
}
