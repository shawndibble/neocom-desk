import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IconButton,
  InfoTooltip,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { BuildPlanRecord } from '@/db';
import type { MaterialPriceBasis } from '@/engine/industry/types';
import { maskNumber } from '@/lib/numberMask';
import { materialPriceBasisOf } from './priceBasis';
import { parseMaterialPricePct, parsePositivePrice, parseSpreadJobs } from './planInputParsers';
import { SourcingInput } from './SourcingInput';
import type { PlanPatch } from './planPatch';

interface PlanPricingFieldsProps {
  plan: BuildPlanRecord;
  update: (patch: PlanPatch) => void;
}

function PricingField({
  id,
  label,
  tooltipLabel,
  tooltip,
  children,
}: {
  id: string;
  label: string;
  tooltipLabel: string;
  tooltip: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-28 flex-1 flex-col gap-1 text-xs">
      <span className="flex items-center gap-1">
        <label htmlFor={id}>{label}</label>
        <InfoTooltip label={tooltipLabel} content={tooltip} />
      </span>
      {children}
    </div>
  );
}

export function PlanPricingFields({ plan, update }: PlanPricingFieldsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-start gap-3">
      <PricingField
        id="build-plan-material-price-basis"
        label={t('industry.materialPriceBasis')}
        tooltipLabel={t('industry.materialPriceBasisTooltipLabel')}
        tooltip={t('industry.materialPriceBasisTooltip')}
      >
        <Select
          value={materialPriceBasisOf(plan.materialPriceBasis)}
          onValueChange={(value) => update({ materialPriceBasis: value as MaterialPriceBasis })}
        >
          <SelectTrigger
            id="build-plan-material-price-basis"
            aria-label={t('industry.materialPriceBasis')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="sell">{t('industry.materialPriceBasisSell')}</SelectItem>
            <SelectItem value="buy">{t('industry.materialPriceBasisBuy')}</SelectItem>
          </SelectContent>
        </Select>
      </PricingField>

      <PricingField
        id="build-plan-material-price-pct"
        label={t('industry.materialPricePct')}
        tooltipLabel={t('industry.materialPricePctTooltipLabel')}
        tooltip={t('industry.materialPricePctTooltip')}
      >
        <SourcingInput
          id="build-plan-material-price-pct"
          value={plan.materialPricePct}
          label={t('industry.materialPricePct')}
          inputMode="decimal"
          widthClassName="w-full"
          size="md"
          placeholder={t('industry.materialPricePctPlaceholder')}
          mine={plan.materialPricePct !== undefined}
          parse={(raw) => parseMaterialPricePct(plan.materialPricePct, raw)}
          onCommit={(materialPricePct) => update({ materialPricePct })}
        />
      </PricingField>

      <PricingField
        id="build-plan-sale-price"
        label={t('industry.salePrice')}
        tooltipLabel={t('industry.salePriceTooltipLabel')}
        tooltip={t('industry.salePriceTooltip')}
      >
        <span className="flex items-center gap-1">
          <SourcingInput
            id="build-plan-sale-price"
            value={plan.productSalePrice}
            label={t('industry.salePrice')}
            inputMode="decimal"
            widthClassName="w-full"
            size="md"
            placeholder={t('industry.salePricePlaceholder')}
            mine={plan.productSalePrice !== undefined}
            parse={(raw) => parsePositivePrice(plan.productSalePrice, raw)}
            onCommit={(productSalePrice) => update({ productSalePrice })}
          />
          {plan.productSalePrice !== undefined && (
            <IconButton
              size="md"
              variant="plain"
              icon={<Icon.Revert size={Icon.ICON_SIZE.sm} />}
              label={t('industry.resetSalePrice', {
                price: maskNumber(plan.productSalePrice),
              })}
              onClick={() => update({ productSalePrice: undefined })}
            />
          )}
        </span>
      </PricingField>

      <PricingField
        id="build-plan-original-spread"
        label={t('industry.originalSpreadJobs')}
        tooltipLabel={t('industry.originalSpreadJobsTooltipLabel')}
        tooltip={t('industry.originalSpreadJobsTooltip')}
      >
        <SourcingInput
          id="build-plan-original-spread"
          value={plan.originalSpreadJobs}
          label={t('industry.originalSpreadJobs')}
          inputMode="numeric"
          widthClassName="w-full"
          size="md"
          placeholder={t('industry.originalSpreadJobsPlaceholder')}
          mine={plan.originalSpreadJobs !== undefined}
          parse={(raw) => parseSpreadJobs(plan.originalSpreadJobs, raw)}
          onCommit={(originalSpreadJobs) => update({ originalSpreadJobs })}
        />
      </PricingField>
    </div>
  );
}
