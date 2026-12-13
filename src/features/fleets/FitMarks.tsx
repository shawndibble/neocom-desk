import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import type { FleetFitMatch } from '@/engine/fleets/fits';
import type { FleetOp, FleetPilotShip, FleetSkillReport } from '@/engine/fleets/types';
import { useTypeNames } from '@/features/character/useTypeNames';
import { AddToPlanBar, type AddedToPlan } from '@/features/skills/AddToPlanBar';
import { isEntryCovered } from '@/features/skills/planner/reorder';
import { targetPlanEntries, useTargetPlan } from '@/features/skills/useTargetPlan';
import { useIsPhone } from '@/lib/useIsPhone';
import { useFleetCatalog } from './fleetFits';

const MATCH = {
  full: { label: 'fleets.fit.full', icon: Icon.Succeeded, className: 'text-success' },
  partial: { label: 'fleets.fit.partial', icon: Icon.Warn, className: 'text-warning' },
  none: { label: 'fleets.fit.none', icon: Icon.Blocked, className: 'text-text-dim' },
} as const;

function counted(ids: readonly number[]): [number, number][] {
  const counts = new Map<number, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
}

export function DoctrineMark({
  match,
  ship,
  typeName,
}: {
  match: FleetFitMatch;
  ship: string;
  typeName: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const { label, icon: Glyph, className } = MATCH[match.state];
  const name = t('fleets.fit.markLabel', { ship, mark: t(label) });
  const lines = (ids: readonly number[], heading: string, tone: string) =>
    counted(ids).map(([typeId, count]) => (
      <div key={`${heading}-${typeId}`} className="flex justify-between gap-2">
        <dt className={tone}>{heading}</dt>
        <dd className="text-right">
          {count > 1
            ? t('fleets.fit.counted', { name: typeName(typeId), number: count })
            : typeName(typeId)}
        </dd>
      </div>
    ));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton size="sm" variant="plain" label={name} icon={<Glyph className={className} />} />
      </PopoverTrigger>
      <PopoverContent
        collisionPadding={8}
        aria-label={name}
        className="w-72 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm"
      >
        <p className="font-semibold">{t(label)}</p>
        {match.state === 'full' && <p className="text-text-dim">{t('fleets.fit.fullDetail')}</p>}
        {match.state === 'none' && <p className="text-text-dim">{t('fleets.fit.noneDetail')}</p>}
        {match.state === 'partial' && (
          <dl className="space-y-1">
            {lines(match.missing, t('fleets.fit.missing'), 'text-warning')}
            {lines(match.extra, t('fleets.fit.extra'), 'text-text-dim')}
          </dl>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function CanFlyMark() {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const label = t('fleets.fit.canFly');
  if (!phone) return <Pill tone="success">{label}</Pill>;
  return (
    <IconButton
      size="sm"
      variant="plain"
      label={label}
      tooltip={label}
      openOnTap
      icon={<Icon.Ships className="text-success" />}
    />
  );
}

export function AddSkills({
  characterId,
  skills,
}: {
  characterId: number;
  skills: FleetSkillReport['missing'];
}) {
  const { t } = useTranslation();
  const target = useTargetPlan(characterId);
  const [added, setAdded] = useState<AddedToPlan | null>(null);
  const planned = targetPlanEntries(target);
  const unplanned = skills
    .map((s) => ({ skillTypeID: s.skillTypeId, targetLevel: s.level }))
    .filter((e) => !isEntryCovered(planned, e.skillTypeID, e.targetLevel));
  const add = async () => {
    const result = await target.addEntries(unplanned, t('fleets.fit.planName'));
    setAdded({ planId: result.planId, planName: result.planName, entries: result.added });
  };
  return (
    <AddToPlanBar
      target={target}
      unplannedCount={unplanned.length}
      addLabel={t('fleets.fit.addToPlan')}
      added={added}
      onAdd={() => void add()}
      onUndo={() => {
        if (!added) return;
        void target.removeEntries(added.planId, added.entries);
        setAdded(null);
      }}
    />
  );
}

export function MissingSkillsMark({
  characterId,
  skills,
}: {
  characterId: number | null;
  skills: FleetSkillReport['missing'];
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const names = useTypeNames(skills.map((s) => s.skillTypeId));
  const label = t('fleets.fit.short', { count: skills.length });
  return (
    <Popover>
      <PopoverTrigger asChild>
        {phone ? (
          <IconButton
            size="sm"
            variant="plain"
            label={label}
            icon={<Icon.Skills className="text-warning" />}
          />
        ) : (
          <button type="button" className={plainTextActionClassName('py-1 text-xs text-warning')}>
            {label}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        collisionPadding={8}
        aria-label={label}
        className="w-64 max-w-[calc(100vw-1rem)] space-y-2 p-3 text-sm"
      >
        <p className="font-semibold">{t('fleets.fit.toTrain')}</p>
        <ul className="space-y-1">
          {skills.map((skill) => (
            <li key={skill.skillTypeId}>
              {t('fleets.fit.skillLevel', {
                name: names.get(skill.skillTypeId) ?? `#${skill.skillTypeId}`,
                level: skill.level,
              })}
            </li>
          ))}
        </ul>
        {characterId !== null && <AddSkills characterId={characterId} skills={skills} />}
      </PopoverContent>
    </Popover>
  );
}

export function FitMarks({ op, pilot }: { op: FleetOp; pilot: FleetPilotShip }) {
  const catalog = useFleetCatalog();
  if (!catalog || op.fits.length === 0) return null;
  const fitting = pilot.eft === null ? null : catalog.fromEft(pilot.eft);
  const chosen = op.fits.find((fit) => fit.id === pilot.fitId);
  const match: FleetFitMatch = fitting
    ? catalog.match(fitting, op.fits)
    : chosen
      ? { state: 'full', fitId: chosen.id }
      : { state: 'none' };
  return (
    <DoctrineMark
      match={match}
      ship={catalog.typeName(pilot.shipTypeId)}
      typeName={catalog.typeName}
    />
  );
}
