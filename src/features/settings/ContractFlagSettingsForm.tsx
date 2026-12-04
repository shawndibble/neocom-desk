import { useTranslation } from 'react-i18next';
import { Fields } from '@/components/ui';
import {
  COLLATERAL_RATIO_OPTIONS,
  useCourierCollateralRatio,
} from '@/features/contractSearch/collateralThreshold';
import {
  ITEM_FLAG_MULTIPLE_OPTIONS,
  useItemFlagMultiple,
} from '@/features/contractSearch/contractFlagThreshold';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SegmentedRow, SettingsFormLoading } from './settingsFields';

export function ContractFlagRows() {
  const { t } = useTranslation();
  const collateralRatio = useCourierCollateralRatio((state) => state.value);
  const setCollateralRatio = useCourierCollateralRatio((state) => state.setValue);
  const itemFlagMultiple = useItemFlagMultiple((state) => state.value);
  const setItemFlagMultiple = useItemFlagMultiple((state) => state.setValue);
  return (
    <>
      <SegmentedRow
        label={t('settings.courierCollateralLabel')}
        hint={t('settings.courierCollateralHint')}
        options={COLLATERAL_RATIO_OPTIONS}
        selected={collateralRatio}
        onSelect={(ratio) => void setCollateralRatio(ratio)}
        labelFor={(ratio) => t('settings.courierCollateralOption', { count: ratio })}
      />
      <SegmentedRow
        label={t('settings.itemContractFlagLabel')}
        hint={t('settings.itemContractFlagHint')}
        options={ITEM_FLAG_MULTIPLE_OPTIONS}
        selected={itemFlagMultiple}
        onSelect={(multiple) => void setItemFlagMultiple(multiple)}
        labelFor={(multiple) => t('settings.itemContractFlagOption', { count: multiple })}
      />
    </>
  );
}

export function ContractFlagSettingsForm() {
  const hydrated = useHydratedStore(useCourierCollateralRatio, useItemFlagMultiple);
  if (!hydrated) return <SettingsFormLoading />;
  return (
    <Fields variant="form">
      <ContractFlagRows />
    </Fields>
  );
}
