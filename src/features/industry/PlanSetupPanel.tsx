import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eyebrow, SegmentedControl, SlideOver } from '@/components/ui';
import type { FacilityKind, IndustryActivity } from '@/engine/industry/types';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import type { MarketSnapshot } from './marketData';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type { BuildGroupSnapshot } from './buildGroups';
import { GroupTargetLink } from './GroupTargetLink';
import { retargetPatch } from './retargetPatch';
import { BpcCoverageWarning } from './PlanVerdictHero';
import { PlanBuildLocationFields } from './PlanBuildLocationFields';
import { PlanPricingFields } from './PlanPricingFields';
import { PlanReactionFields } from './PlanReactionFields';
import type { PlanPatch } from './planPatch';
import { buildLocationText, materialPriceText, reactionLocationText } from './planSetupSummary';

export type PlanSetupSectionId = 'copy' | 'build' | 'reactions' | 'prices';

export interface InventionSetupSection {
  copyFirst: boolean;
  copyFromText: string;
  onCopyFirstChange: (copyFirst: boolean) => void;
}

interface PlanSetupPanelProps {
  section: PlanSetupSectionId | null;
  onClose: () => void;
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  activity: IndustryActivity;
  hub: TradeHub;
  facilityPreset: (typeof FACILITY_PRESETS)[FacilityKind];
  buildSystem: { id: number; name: string } | null;
  buildLocationName: string | null;
  costIndexMissing: boolean;
  snapshot: MarketSnapshot | null;
  includeReactions: boolean;
  reactionBuildSystem: { id: number; name: string } | null;
  reactionBuildLocationName: string | null;
  reactionsInHighsec: boolean;
  bpcCoverage: { coveredRuns: number; neededRuns: number } | null;
  groupSnapshot: BuildGroupSnapshot | null;
  update: (patch: PlanPatch) => void;
  movePlan: (patch: PlanPatch) => void;
  toggleIncludeReactions: (include: boolean) => void;
  invention?: InventionSetupSection;
}

function PlanSetupSection({
  id,
  openedAt,
  title,
  value,
  children,
}: {
  id: PlanSetupSectionId;
  openedAt: PlanSetupSectionId | null;
  title: string;
  value: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (openedAt === id) ref.current?.scrollIntoView({ block: 'start' });
  }, [openedAt, id]);
  return (
    <section ref={ref} aria-labelledby={titleId} className="scroll-mt-2">
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
        <Eyebrow as="h3" id={titleId}>
          {title}
        </Eyebrow>
        <span className="min-w-0 truncate text-xs text-text">{value}</span>
      </div>
      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function PlanSetupPanel({
  section,
  onClose,
  plan,
  catalog,
  activity,
  hub,
  facilityPreset,
  buildSystem,
  buildLocationName,
  costIndexMissing,
  snapshot,
  includeReactions,
  reactionBuildSystem,
  reactionBuildLocationName,
  reactionsInHighsec,
  bpcCoverage,
  groupSnapshot,
  update,
  movePlan,
  toggleIncludeReactions,
  invention,
}: PlanSetupPanelProps) {
  const { t } = useTranslation();
  return (
    <SlideOver
      open={section !== null}
      onClose={onClose}
      title={t('industry.setupPanelTitle')}
      subtitle={plan.name}
    >
      <div className="space-y-5 p-4 text-xs">
        {invention && (
          <PlanSetupSection
            id="copy"
            openedAt={section}
            title={t('industry.inventionPage.copyFrom')}
            value={invention.copyFromText}
          >
            <SegmentedControl
              label={t('industry.inventionPage.t1Copies')}
              size="sm"
              uppercase={false}
              options={[
                { value: 'copy', label: t('industry.inventionPage.copyFirst') },
                { value: 'have', label: t('industry.inventionPage.useCopies') },
              ]}
              value={invention.copyFirst ? 'copy' : 'have'}
              onChange={(value) => invention.onCopyFirstChange(value === 'copy')}
            />
          </PlanSetupSection>
        )}

        {!invention && bpcCoverage && (
          <BpcCoverageWarning
            coverage={bpcCoverage}
            blueprintName={nameForType(catalog, plan.blueprintTypeID)}
            onSetRuns={(runs) => update({ runs })}
          />
        )}

        <PlanSetupSection
          id="build"
          openedAt={section}
          title={invention ? t('industry.inventionPage.inventAt') : t('industry.setupSectionBuild')}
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
          {!invention && (
            <GroupTargetLink
              plan={plan}
              snapshot={groupSnapshot}
              onApply={() => groupSnapshot && update(retargetPatch(groupSnapshot))}
            />
          )}
          <PlanBuildLocationFields
            plan={plan}
            activity={activity}
            hub={hub}
            facilityPreset={facilityPreset}
            buildSystem={buildSystem}
            buildLocationName={buildLocationName}
            costIndexMissing={costIndexMissing}
            snapshot={snapshot}
            update={update}
            movePlan={movePlan}
            labRigs={invention !== undefined}
          />
        </PlanSetupSection>

        {!invention && activity === 'manufacturing' && (
          <PlanSetupSection
            id="reactions"
            openedAt={section}
            title={t('industry.setupSectionReactions')}
            value={
              includeReactions
                ? reactionLocationText(
                    plan,
                    reactionBuildSystem?.name ?? null,
                    reactionBuildLocationName,
                    t
                  )
                : t('industry.setupReactionsOff')
            }
          >
            <PlanReactionFields
              plan={plan}
              includeReactions={includeReactions}
              reactionBuildSystem={reactionBuildSystem}
              reactionBuildLocationName={reactionBuildLocationName}
              reactionsInHighsec={reactionsInHighsec}
              update={update}
              toggleIncludeReactions={toggleIncludeReactions}
            />
          </PlanSetupSection>
        )}

        <PlanSetupSection
          id="prices"
          openedAt={section}
          title={t('industry.setupSectionPrices')}
          value={materialPriceText(plan, t)}
        >
          <PlanPricingFields plan={plan} update={update} salePrice={invention === undefined} />
        </PlanSetupSection>
      </div>
    </SlideOver>
  );
}
