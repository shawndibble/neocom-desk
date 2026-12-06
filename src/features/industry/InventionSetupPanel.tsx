import { useTranslation } from 'react-i18next';
import { SegmentedControl, SlideOver } from '@/components/ui';
import type { FacilityKind } from '@/engine/industry/types';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import { PlanBuildLocationFields } from './PlanBuildLocationFields';
import { PlanMaterialPricingFields } from './PlanPricingFields';
import { PlanSetupSection } from './PlanSetupPanel';
import type { PlanPatch } from './planPatch';
import { buildLocationText, materialPriceText } from './planSetupSummary';

export type InventionSetupSectionId = 'copy' | 'build' | 'prices';

interface InventionSetupPanelProps {
  section: InventionSetupSectionId | null;
  onClose: () => void;
  plan: BuildPlanRecord;
  hub: TradeHub;
  facilityPreset: (typeof FACILITY_PRESETS)[FacilityKind];
  buildSystem: { id: number; name: string } | null;
  buildLocationName: string | null;
  costIndexMissing: boolean;
  copyFirst: boolean;
  copyFromText: string;
  onCopyFirstChange: (copyFirst: boolean) => void;
  update: (patch: PlanPatch) => void;
  movePlan: (patch: PlanPatch) => void;
}

export function InventionSetupPanel({
  section,
  onClose,
  plan,
  hub,
  facilityPreset,
  buildSystem,
  buildLocationName,
  costIndexMissing,
  copyFirst,
  copyFromText,
  onCopyFirstChange,
  update,
  movePlan,
}: InventionSetupPanelProps) {
  const { t } = useTranslation();
  return (
    <SlideOver
      open={section !== null}
      onClose={onClose}
      title={t('industry.setupPanelTitle')}
      subtitle={plan.name}
    >
      <div className="space-y-5 p-4 text-xs">
        <PlanSetupSection
          id="copy"
          openedAt={section}
          title={t('industry.inventionPage.copyFrom')}
          value={copyFromText}
        >
          <SegmentedControl
            label={t('industry.inventionPage.t1Copies')}
            size="sm"
            uppercase={false}
            options={[
              { value: 'copy', label: t('industry.inventionPage.copyFirst') },
              { value: 'have', label: t('industry.inventionPage.useCopies') },
            ]}
            value={copyFirst ? 'copy' : 'have'}
            onChange={(value) => onCopyFirstChange(value === 'copy')}
          />
        </PlanSetupSection>

        <PlanSetupSection
          id="build"
          openedAt={section}
          title={t('industry.inventionPage.inventAt')}
          value={buildLocationText(
            {
              plan,
              facilityPreset,
              buildSystemName: buildSystem?.name ?? null,
              buildLocationName,
              hub,
            },
            t
          )}
        >
          <PlanBuildLocationFields
            plan={plan}
            activity="manufacturing"
            hub={hub}
            facilityPreset={facilityPreset}
            buildSystem={buildSystem}
            buildLocationName={buildLocationName}
            costIndexMissing={costIndexMissing}
            snapshot={null}
            update={update}
            movePlan={movePlan}
            labRigs
          />
        </PlanSetupSection>

        <PlanSetupSection
          id="prices"
          openedAt={section}
          title={t('industry.setupSectionPrices')}
          value={materialPriceText(plan, t)}
        >
          <PlanMaterialPricingFields plan={plan} update={update} />
        </PlanSetupSection>
      </div>
    </SlideOver>
  );
}
