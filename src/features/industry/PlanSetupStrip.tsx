import { useTranslation } from 'react-i18next';
import { textActionClassName } from '@/components/ui/textActionClassName';
import type { BuildPlanRecord } from '@/db';
import type { FacilityKind, IndustryActivity } from '@/engine/industry/types';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { TradeHub } from '@/market/hubs';
import { PlanSetupFacts } from './PlanSetupFacts';

interface PlanSetupStripProps {
  panelOpen: boolean;
  onEdit: () => void;
  plan: BuildPlanRecord;
  activity: IndustryActivity;
  hub: TradeHub;
  facilityPreset: (typeof FACILITY_PRESETS)[FacilityKind];
  buildSystemName: string | null;
  buildLocationName: string | null;
  includeReactions: boolean;
  reactionBuildSystemName: string | null;
  reactionBuildLocationName: string | null;
  reactionsInHighsec: boolean;
  resolvedMe: number;
  resolvedTe: number;
  lacksBlueprintRow: boolean;
}

export function PlanSetupStrip({
  panelOpen,
  onEdit,
  plan,
  activity,
  hub,
  facilityPreset,
  buildSystemName,
  buildLocationName,
  includeReactions,
  reactionBuildSystemName,
  reactionBuildLocationName,
  reactionsInHighsec,
  resolvedMe,
  resolvedTe,
  lacksBlueprintRow,
}: PlanSetupStripProps) {
  return (
    <>
      <PlanSetupFacts
        plan={plan}
        activity={activity}
        hub={hub}
        facilityPreset={facilityPreset}
        buildSystemName={buildSystemName}
        buildLocationName={buildLocationName}
        includeReactions={includeReactions}
        reactionBuildSystemName={reactionBuildSystemName}
        reactionBuildLocationName={reactionBuildLocationName}
        reactionsInHighsec={reactionsInHighsec}
        resolvedMe={resolvedMe}
        resolvedTe={resolvedTe}
        lacksBlueprintRow={lacksBlueprintRow}
      />
      <PlanSetupEditButton panelOpen={panelOpen} onEdit={onEdit} />
    </>
  );
}

export function PlanSetupEditButton({
  panelOpen,
  onEdit,
}: {
  panelOpen: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={textActionClassName('ml-auto shrink-0')}
      aria-haspopup="dialog"
      aria-expanded={panelOpen}
      onClick={onEdit}
    >
      {t('industry.setupEdit')}
    </button>
  );
}
