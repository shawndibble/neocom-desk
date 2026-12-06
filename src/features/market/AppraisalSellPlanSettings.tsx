import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IskInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
  TextInput,
} from '@/components/ui';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import type { MinListGain } from '@/engine/market/appraisalSellGroups';
import { parseLocalizedNumber } from '@/engine/numbers/parseLocalizedNumber';
import { formatIsk, parseIskAmount } from '@/lib/isk';
import type { OrderSlotsReadout } from './useAppraisalOrderSlots';

export interface SellPlanSettingsValue {
  minGain: MinListGain;
  onMinGainChange: (next: MinListGain) => void;
  freeSlots: number | null;
  slotsOverride: number | null;
  orderSlots: OrderSlotsReadout | null;
  onFreeSlotsChange: (next: number | null) => void;
}

function wholeNumber(text: string): number | null {
  const value = parseLocalizedNumber(text);
  return value !== null && Number.isInteger(value) && value >= 0 ? value : null;
}

function SettingsFields({
  minGain,
  onMinGainChange,
  slotsOverride,
  orderSlots,
  onFreeSlotsChange,
}: SellPlanSettingsValue) {
  const { t } = useTranslation();
  const slotsId = useId();
  const [gainText, setGainText] = useState(minGain.value === 0 ? '' : String(minGain.value));
  const [slotsText, setSlotsText] = useState(slotsOverride === null ? '' : String(slotsOverride));

  function changeGain(text: string) {
    setGainText(text);
    const value =
      text.trim() === '' ? 0 : minGain.unit === 'isk' ? parseIskAmount(text) : Number(text);
    if (value !== null && Number.isFinite(value) && value >= 0) {
      onMinGainChange({ unit: minGain.unit, value });
    }
  }

  function changeSlots(text: string) {
    setSlotsText(text);
    if (text.trim() === '') onFreeSlotsChange(null);
    else {
      const value = wholeNumber(text);
      if (value !== null) onFreeSlotsChange(value);
    }
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('market.appraisal.sellPlan.minGainTitle')}</span>
        <div className="flex items-center gap-2">
          <SegmentedControl
            label={t('market.appraisal.sellPlan.minGainUnit')}
            size="sm"
            uppercase={false}
            options={[
              { value: 'isk', label: t('market.appraisal.sellPlan.unitIsk') },
              { value: 'pct', label: t('market.appraisal.sellPlan.unitPct') },
            ]}
            value={minGain.unit}
            onChange={(unit) => {
              setGainText('');
              onMinGainChange({ unit, value: 0 });
            }}
          />
          {minGain.unit === 'isk' ? (
            <IskInput
              size="sm"
              aria-label={t('market.appraisal.sellPlan.minGainIsk')}
              value={gainText}
              onChange={changeGain}
              className="min-w-0 flex-1 text-right"
            />
          ) : (
            <TextInput
              size="sm"
              inputMode="decimal"
              aria-label={t('market.appraisal.sellPlan.minGainPct')}
              value={gainText}
              onChange={(e) => changeGain(e.target.value)}
              className="min-w-0 flex-1 text-right"
            />
          )}
        </div>
        <p className="text-xs text-text-dim">{t('market.appraisal.sellPlan.minGainHelp')}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={slotsId} className="text-xs font-medium">
          {t('market.appraisal.sellPlan.slotsTitle')}
        </label>
        <TextInput
          id={slotsId}
          size="sm"
          inputMode="numeric"
          value={slotsText}
          placeholder={orderSlots === null ? undefined : String(orderSlots.free)}
          onChange={(e) => changeSlots(e.target.value)}
          className="w-20 text-right"
        />
        <p className="text-xs text-text-dim">
          {orderSlots === null
            ? t('market.appraisal.sellPlan.slotsHelpUnknown')
            : t('market.appraisal.sellPlan.slotsHelp', {
                limit: orderSlots.limit,
                open: orderSlots.open,
              })}
        </p>
      </div>
    </div>
  );
}

export function AppraisalSellPlanSettings(props: SellPlanSettingsValue) {
  const { t } = useTranslation();
  const { minGain, freeSlots } = props;
  const gain =
    minGain.value === 0
      ? t('market.appraisal.sellPlan.anyGain')
      : minGain.unit === 'isk'
        ? t('market.appraisal.sellPlan.minIsk', { amount: formatIsk(minGain.value) })
        : t('market.appraisal.sellPlan.minPct', { amount: minGain.value });
  const slots =
    freeSlots === null
      ? t('market.appraisal.sellPlan.slotsUnset')
      : t('market.appraisal.sellPlan.slotsCount', { count: freeSlots });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={plainTextActionClassName('min-h-9 md:min-h-6')}>
          {t('market.appraisal.sellPlan.settingsSummary', { gain, slots })}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label={t('market.appraisal.sellPlan.settingsLabel')}
        className="w-[min(20rem,calc(100vw-1.5rem))] p-2"
      >
        <SettingsFields {...props} />
      </PopoverContent>
    </Popover>
  );
}
