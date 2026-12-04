import { StructureFeesList } from '@/features/market/StructureFeesList';
import { Fields, Panel } from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useDefaultMarketHub, useGlobalClosest, useMarketHub } from '@/features/market/hub';
import { usePageHubs, useParkedPageHubs } from '@/features/market/pageHubs';
import { useHubByCharacter } from '@/features/market/characterHubs';
import { TradeHubField } from '@/features/settings/TradeHubField';
import { PageHubsField } from '@/features/settings/PageHubsField';
import { useCourierCollateralRatio } from '@/features/contractSearch/collateralThreshold';
import { useItemFlagMultiple } from '@/features/contractSearch/contractFlagThreshold';
import { ContractFlagRows } from '@/features/settings/ContractFlagSettingsForm';
import { RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { LpValueField } from '@/features/settings/LpValueSettingsForm';
import { SettingsPanelLoading } from '@/features/settings/settingsFields';

export function MarketDefaultsPanel() {
  const hubHydrated = useHydratedStore(
    useDefaultMarketHub,
    useHubByCharacter,
    useMarketHub,
    usePageHubs,
    useParkedPageHubs,
    useGlobalClosest
  );
  const collateralHydrated = useHydratedStore(useCourierCollateralRatio);
  const itemFlagHydrated = useHydratedStore(useItemFlagMultiple);
  const refining = useRefiningSetup();
  const hydrated = hubHydrated && collateralHydrated && itemFlagHydrated && refining.hydrated;

  if (!hydrated) return <SettingsPanelLoading />;

  return (
    <Panel>
      <div className="space-y-4">
        <Fields variant="form">
          <TradeHubField />

          <PageHubsField />

          <RefiningSetupFields refining={refining} />

          <ContractFlagRows />

          <LpValueField id="settings-lp-value" />
        </Fields>
        <StructureFeesList />
      </div>
    </Panel>
  );
}
