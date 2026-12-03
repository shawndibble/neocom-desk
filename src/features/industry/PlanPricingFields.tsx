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
import { maskNumber, unmaskNumber } from '@/lib/numberMask';
import { materialPriceBasisOf } from './priceBasis';
import { parseMaterialPricePct, parseSpreadJobs } from './planInputParsers';
import { SourcingInput } from './SourcingInput';
import type { PlanPatch } from './planPatch';

interface PlanPricingFieldsProps {
  plan: BuildPlanRecord;
  update: (patch: PlanPatch) => void;
}

export function PlanPricingFields({ plan, update }: PlanPricingFieldsProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex min-w-28 flex-1 flex-col gap-1 text-xs">
        <span className="flex items-center gap-1">
          <label htmlFor="build-plan-material-price-basis">
            {t('industry.materialPriceBasis')}
          </label>
          <InfoTooltip
            label={t('industry.materialPriceBasisTooltipLabel')}
            content={t('industry.materialPriceBasisTooltip')}
          />
        </span>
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
      </div>
      <div className="flex min-w-28 flex-1 flex-col gap-1 text-xs">
        <span className="flex items-center gap-1">
          <label htmlFor="build-plan-material-price-pct">{t('industry.materialPricePct')}</label>
          <InfoTooltip
            label={t('industry.materialPricePctTooltipLabel')}
            content={t('industry.materialPricePctTooltip')}
          />
        </span>
        <SourcingInput
          id="build-plan-material-price-pct"
          value={plan.materialPricePct}
          label={t('industry.materialPricePct')}
          inputMode="decimal"
          widthClassName="w-full"
          size="md"
          placeholder="100"
          mine={plan.materialPricePct !== undefined}
          parse={(raw) => parseMaterialPricePct(plan.materialPricePct, raw)}
          onCommit={(materialPricePct) => update({ materialPricePct })}
        />
      </div>
      <div className="flex min-w-28 flex-1 flex-col gap-1 text-xs">
        <span className="flex items-center gap-1">
          <label htmlFor="build-plan-sale-price">{t('industry.salePrice')}</label>
          <InfoTooltip
            label={t('industry.salePriceTooltipLabel')}
            content={t('industry.salePriceTooltip')}
          />
        </span>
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
            parse={(raw) => {
              if (raw.trim() === '') return undefined;
              const value = unmaskNumber(raw);
              return value !== undefined && value > 0 ? value : plan.productSalePrice;
            }}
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
      </div>
      <div className="flex min-w-28 flex-1 flex-col gap-1 text-xs">
        <span className="flex items-center gap-1">
          <label htmlFor="build-plan-original-spread">{t('industry.originalSpreadJobs')}</label>
          <InfoTooltip
            label={t('industry.originalSpreadJobsTooltipLabel')}
            content={t('industry.originalSpreadJobsTooltip')}
          />
        </span>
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
      </div>
    </div>
  );
}
