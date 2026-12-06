import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BuildPlanRecord } from '@/db';
import { resolveRigFit, type FacilityPreset } from '@/engine/industry/types';
import type { TradeHub } from '@/market/hubs';
import { SetupFact, SetupFactList } from './PlanSetupFacts';
import { PlanSetupEditButton } from './PlanSetupStrip';
import { buildLocationText, materialPriceText } from './planSetupSummary';
import { rigFitSummaryLabel } from './rigFitLabels';

interface InventionSetupStripProps {
  panelOpen: boolean;
  onEdit: () => void;
  plan: BuildPlanRecord;
  hub: TradeHub;
  facilityPreset: FacilityPreset;
  buildSystemName: string | null;
  buildLocationName: string | null;
  copyFrom: string;
  copyFromWarn: boolean;
  feeds: ReactNode;
}

export function InventionSetupStrip({
  panelOpen,
  onEdit,
  plan,
  hub,
  facilityPreset,
  buildSystemName,
  buildLocationName,
  copyFrom,
  copyFromWarn,
  feeds,
}: InventionSetupStripProps) {
  const { t } = useTranslation();
  return (
    <>
      <SetupFactList>
        <SetupFact label={t('industry.inventionPage.copyFrom')} warn={copyFromWarn}>
          {copyFrom}
        </SetupFact>
        <SetupFact label={t('industry.inventionPage.inventAt')}>
          {buildLocationText({ plan, facilityPreset, buildSystemName, buildLocationName, hub }, t)}
        </SetupFact>
        {facilityPreset.structure && (
          <>
            <SetupFact label={t('industry.setupChipRig')}>
              {rigFitSummaryLabel(resolveRigFit(plan), t)}
            </SetupFact>
            <SetupFact
              label={t('industry.setupChipTax')}
            >{`${plan.facilityTaxPct ?? 0}%`}</SetupFact>
          </>
        )}
        <SetupFact label={t('industry.tradeHub')}>{hub.systemName}</SetupFact>
        <SetupFact label={t('industry.materialPriceBasis')}>{materialPriceText(plan, t)}</SetupFact>
        {feeds && <SetupFact label={t('industry.inventionPage.feeds')}>{feeds}</SetupFact>}
      </SetupFactList>
      <PlanSetupEditButton panelOpen={panelOpen} onEdit={onEdit} />
    </>
  );
}
