import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { romanLevel } from '@/engine/projection';
import type { SkillGateVerdict } from '@/engine/industry/skillGate';
import type { PlanEntry } from '@/engine/types';
import { formatCountdown } from '@/lib/duration';
import { AddToPlanBar, type AddedToPlan } from '@/features/skills/AddToPlanBar';
import { cloneStateFor, useCloneStates } from '@/features/skills/cloneState';
import { isEntryCovered } from '@/features/skills/planner/reorder';
import { usePlanEditorData } from '@/features/skills/planner/usePlanEditorData';
import { scheduleEntries } from '@/features/skills/ships/scheduleEntries';
import { SkillLink } from '@/features/entities';
import { targetPlanEntries, useTargetPlan } from '@/features/skills/useTargetPlan';
import { useHydratedStore } from '@/lib/useHydratedStore';

type GatedVerdict = Extract<SkillGateVerdict, { gated: true }>;

export interface SkillGateMarkerProps {
  verdict: GatedVerdict;
  nameForSkill: (typeID: number) => string;
  nameForCharacter: (characterId: number) => string;
  newPlanName?: string;
  quiet?: boolean;
  lockOnly?: boolean;
}

export function SkillGateMarker({
  verdict,
  nameForSkill,
  nameForCharacter,
  newPlanName,
  quiet = false,
  lockOnly = false,
}: SkillGateMarkerProps) {
  const { t } = useTranslation();
  const { shortfall } = verdict;
  const label =
    shortfall.length === 1
      ? t('industry.skillGateMarkerSingle', {
          skill: nameForSkill(shortfall[0]!.typeID),
          level: romanLevel(shortfall[0]!.needLevel),
        })
      : t('industry.skillGateMarkerMany', { count: shortfall.length });

  const trigger = (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={`${t('industry.skillGateTooltipTitle')}: ${label}`}
        onClick={(event) => event.stopPropagation()}
        className={cx(
          'inline-flex max-w-full shrink-0 items-center gap-1 rounded-xs text-left',
          lockOnly
            ? 'ml-0.5 p-0.5 align-text-bottom text-warning enabled:hover:bg-warning/10 enabled:active:bg-warning/20'
            : quiet
              ? 'p-0.5 text-text-dim enabled:hover:text-warning'
              : 'border border-warning/60 px-1.5 py-0.5 text-warning enabled:hover:border-warning enabled:hover:bg-warning/10 enabled:active:bg-warning/20',
          interactiveClassName,
          focusRingClassName
        )}
      >
        <Icon.SkillLocked size={Icon.ICON_SIZE.sm} />
        {!quiet && !lockOnly && (
          <span className="min-w-0 text-[0.6875rem] leading-tight">{label}</span>
        )}
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover>
      {lockOnly ? <Tooltip content={label}>{trigger}</Tooltip> : trigger}
      <PopoverContent
        align="start"
        aria-label={`${t('industry.skillGateTooltipTitle')}: ${label}`}
        className="w-80 max-w-[calc(100vw-2rem)] p-3"
        onClick={(event) => event.stopPropagation()}
      >
        <SkillGatePopoverBody
          verdict={verdict}
          nameForSkill={nameForSkill}
          nameForCharacter={nameForCharacter}
          newPlanName={newPlanName}
        />
      </PopoverContent>
    </Popover>
  );
}

function SkillGatePopoverBody({
  verdict,
  nameForSkill,
  nameForCharacter,
  newPlanName,
}: SkillGateMarkerProps) {
  const { t } = useTranslation();
  const { shortfall, bestCharacterId } = verdict;
  const [added, setAdded] = useState<AddedToPlan | null>(null);
  const { catalog, trainedSkills, attributes, implants } = usePlanEditorData(bestCharacterId);
  const target = useTargetPlan(bestCharacterId);
  const cloneStates = useCloneStates((state) => state.value);
  useHydratedStore(useCloneStates);
  const cloneState = cloneStateFor(cloneStates, bestCharacterId);

  const entries = useMemo(
    (): PlanEntry[] => shortfall.map((s) => ({ skillTypeID: s.typeID, targetLevel: s.needLevel })),
    [shortfall]
  );
  const scheduled = useMemo(
    () =>
      catalog
        ? scheduleEntries(entries, {
            skills: catalog.engineSkills,
            trainedSkills,
            attributes,
            implants,
            cloneState,
          })
        : null,
    [catalog, entries, trainedSkills, attributes, implants, cloneState]
  );

  const planEntries = targetPlanEntries(target);
  const unplanned = entries.filter(
    (e) => !isEntryCovered(planEntries, e.skillTypeID, e.targetLevel)
  );
  const totalSeconds = scheduled?.reduce((sum, step) => sum + step.seconds, 0) ?? null;
  const stepsBySkill = useMemo(() => {
    const bySkill = new Map<number, { targetLevel: number; seconds: number }>();
    for (const step of scheduled ?? []) {
      const row = bySkill.get(step.skillTypeID) ?? { targetLevel: 0, seconds: 0 };
      row.targetLevel = Math.max(row.targetLevel, step.level);
      row.seconds += step.seconds;
      bySkill.set(step.skillTypeID, row);
    }
    return bySkill;
  }, [scheduled]);
  const shortfallIds = new Set(shortfall.map((s) => s.typeID));
  const prerequisites = [...stepsBySkill].filter(([typeID]) => !shortfallIds.has(typeID));
  const planName = newPlanName ?? t('industry.skillGatePlanName');

  async function add() {
    const result = await target.addEntries(unplanned, planName, { name: planName });
    if (result.added.length === 0) return;
    setAdded({ planId: result.planId, planName: result.planName, entries: result.added });
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-text">{t('industry.skillGateTooltipTitle')}</p>
      <ul className="space-y-1 text-xs">
        {shortfall.map((s) => {
          const seconds = stepsBySkill.get(s.typeID)?.seconds;
          return (
            <li key={s.typeID} className="flex flex-wrap items-baseline gap-x-2">
              <SkillLink typeId={s.typeID}>{nameForSkill(s.typeID)}</SkillLink>
              <span className="text-text-dim tabular-nums">
                {s.haveLevel === 0 ? '—' : romanLevel(s.haveLevel)} → {romanLevel(s.needLevel)}
              </span>
              {seconds !== undefined && seconds > 0 && (
                <span className="text-text-dim">{formatCountdown(seconds)}</span>
              )}
              {isEntryCovered(planEntries, s.typeID, s.needLevel) && (
                <span className="text-accent">{t('skills.fitCheck.inPlan')}</span>
              )}
            </li>
          );
        })}
        {prerequisites.map(([typeID, row]) => {
          const haveLevel = trainedSkills.get(typeID)?.level ?? 0;
          return (
            <li key={typeID} className="flex flex-wrap items-baseline gap-x-2">
              <SkillLink typeId={typeID}>{nameForSkill(typeID)}</SkillLink>
              <span className="text-text-dim tabular-nums">
                {haveLevel === 0 ? '—' : romanLevel(haveLevel)} → {romanLevel(row.targetLevel)}
              </span>
              {row.seconds > 0 && (
                <span className="text-text-dim">{formatCountdown(row.seconds)}</span>
              )}
              <span className="text-text-dim">{t('industry.skillGatePrerequisite')}</span>
              {isEntryCovered(planEntries, typeID, row.targetLevel) && (
                <span className="text-accent">{t('skills.fitCheck.inPlan')}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-text-dim">
        {totalSeconds !== null && totalSeconds > 0
          ? t('industry.skillGateBestOnTime', {
              character: nameForCharacter(bestCharacterId),
              time: formatCountdown(totalSeconds),
            })
          : t('industry.skillGateBestOn', { character: nameForCharacter(bestCharacterId) })}
      </p>
      <AddToPlanBar
        target={target}
        unplannedCount={unplanned.length}
        added={added}
        onAdd={() => void add()}
        onUndo={() => {
          if (!added) return;
          void target.removeEntries(added.planId, added.entries);
          setAdded(null);
        }}
      />
    </div>
  );
}
