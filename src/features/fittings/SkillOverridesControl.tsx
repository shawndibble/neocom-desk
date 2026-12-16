import { useMemo, useState } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useTranslation } from 'react-i18next';
import {
  Button,
  IconButton,
  Modal,
  SearchInput,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import {
  hasSkillOverrides,
  withoutPlan,
  withSkillLevel,
  type SkillBase,
} from '@/engine/fittings/skillOverrides';
import { loadSkills } from '@/sde/loadSde';
import type { SkillType } from '@/sde/types';
import type { SkillPlanRecord } from '@/db';
import { useTargetPlan } from '@/features/skills/useTargetPlan';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { formatCountdown } from '@/lib/duration';
import { planTraining } from './planTraining';
import { useAppliedPlan, useSkillOverrides } from './statsConditions';
import { useTrainingSchedule } from './useTrainingSchedule';

const BASES: readonly SkillBase[] = ['character', 'all0', 'allV'];
const LEVELS = [0, 1, 2, 3, 4, 5];
const MATCHES_SHOWN = 12;

function useSkillCatalogue(enabled: boolean): SkillType[] | null {
  return useKeyedLoad('skills', loadSkills, !enabled).data ?? null;
}

function LevelSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (level: number) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(level) => onChange(Number(level))}>
      <SelectTrigger aria-label={label} className="w-16 shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LEVELS.map((level) => (
          <SelectItem key={level} value={String(level)}>
            {level}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CustomLevelsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const skills = useSkillOverrides((state) => state.skills);
  const setSkills = useSkillOverrides((state) => state.setSkills);
  const catalogue = useSkillCatalogue(open);
  const [query, setQuery] = useState('');
  const byId = useMemo(
    () => new Map((catalogue ?? []).map((skill) => [skill.typeID, skill])),
    [catalogue]
  );
  const overridden = Object.entries(skills.levels).map(([typeId, level]) => ({
    typeId: Number(typeId),
    level,
  }));
  const needle = query.trim().toLowerCase();
  const matches =
    needle === '' || catalogue === null
      ? []
      : catalogue
          .filter((skill) => skill.name.toLowerCase().includes(needle))
          .filter((skill) => skills.levels[skill.typeID] === undefined)
          .slice(0, MATCHES_SHOWN);
  const nameOf = (typeId: number) => byId.get(typeId)?.name ?? `#${typeId}`;
  const set = (typeId: number, level: number | null) =>
    setSkills(withSkillLevel(useSkillOverrides.getState().skills, typeId, level));

  return (
    <Modal open={open} onClose={onClose} title={t('fittings.skillOverrides.customTitle')}>
      <div className="space-y-3">
        <p className="text-xs text-text-dim">{t('fittings.skillOverrides.customHint')}</p>
        {overridden.length > 0 && (
          <ul className="space-y-1">
            {overridden.map(({ typeId, level }) => (
              <li key={typeId} className="flex items-center gap-2 rounded-xs bg-panel-2 p-1.5">
                <span className="min-w-0 flex-1 truncate text-sm">{nameOf(typeId)}</span>
                <LevelSelect
                  label={t('fittings.skillOverrides.levelOf', { name: nameOf(typeId) })}
                  value={level}
                  onChange={(next) => set(typeId, next)}
                />
                <IconButton
                  variant="plain"
                  size="sm"
                  icon={<Icon.Close />}
                  label={t('fittings.skillOverrides.remove', { name: nameOf(typeId) })}
                  onClick={() => set(typeId, null)}
                />
              </li>
            ))}
          </ul>
        )}
        <SearchInput
          aria-label={t('fittings.skillOverrides.search')}
          placeholder={t('fittings.skillOverrides.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {catalogue === null && needle !== '' && (
          <Spinner
            size="sm"
            showLabel
            label={t('fittings.skillOverrides.loading')}
            className="text-xs"
          />
        )}
        <ul className="space-y-1">
          {matches.map((skill) => (
            <li key={skill.typeID}>
              <Button
                size="sm"
                align="start"
                className={`w-full ${tappableRowClassName}`}
                onClick={() => {
                  set(skill.typeID, 5);
                  setQuery('');
                }}
              >
                {t('fittings.skillOverrides.add', { name: skill.name })}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button size="sm" onClick={onClose}>
            {t('fittings.skillOverrides.done')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const CUSTOM_ENTRY = 'custom';
const PLAN_PREFIX = 'plan:';

function PlanChoices({
  characterId,
  plans,
}: {
  characterId: number;
  plans: readonly SkillPlanRecord[];
}) {
  const { t } = useTranslation();
  const { scheduleEntriesFor } = useTrainingSchedule(characterId);
  const sorted = useMemo(() => [...plans].sort((a, b) => a.name.localeCompare(b.name)), [plans]);
  const detailOf = (plan: SkillPlanRecord) => {
    const training = planTraining(plan, scheduleEntriesFor);
    if (!training) return null;
    if (training.levels === 0) return t('fittings.skillOverrides.planTrained');
    return t('fittings.skillOverrides.planDetail', {
      count: training.levels,
      time: formatCountdown(training.seconds),
    });
  };

  return (
    <SelectGroup>
      <SelectLabel>{t('fittings.skillOverrides.planGroup')}</SelectLabel>
      {sorted.map((plan) => (
        <SelectItem key={plan.id} value={`${PLAN_PREFIX}${plan.id}`} textValue={plan.name}>
          <span className="flex items-baseline gap-4">
            <span className="max-w-40 truncate">{plan.name}</span>
            <span className="text-xs text-text-dim">{detailOf(plan)}</span>
          </span>
        </SelectItem>
      ))}
    </SelectGroup>
  );
}

export function SkillOverridesControl() {
  const { t } = useTranslation();
  const skills = useSkillOverrides((state) => state.skills);
  const setSkills = useSkillOverrides((state) => state.setSkills);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const { plans } = useTargetPlan(characterId);
  const plan = useAppliedPlan();
  const label = t('fittings.skillOverrides.label');
  const visitor = characterId === null;
  const base = visitor && skills.base === 'character' ? 'allV' : skills.base;
  const customCount = Object.keys(skills.levels).length;
  const overridden = hasSkillOverrides(skills);
  const shown = [
    plan
      ? t('fittings.skillOverrides.ownPlus', { plan: plan.name })
      : t(`fittings.skillOverrides.base.${base}`),
    customCount > 0 && t('fittings.skillOverrides.customCount', { count: customCount }),
  ]
    .filter(Boolean)
    .join(' + ');

  return (
    <>
      <Select
        open={open}
        onOpenChange={setOpen}
        value={skills.planId === undefined ? base : `${PLAN_PREFIX}${skills.planId}`}
        onValueChange={(value) => {
          if (value === CUSTOM_ENTRY) setEditing(true);
          else if (value.startsWith(PLAN_PREFIX))
            setSkills({ ...skills, base: 'character', planId: value.slice(PLAN_PREFIX.length) });
          else setSkills({ ...withoutPlan(skills), base: value as SkillBase });
        }}
      >
        <SelectTrigger aria-label={label} size="sm" active={overridden} className="min-w-0 flex-1">
          <span className="min-w-0 truncate">
            <span className="text-text-dim">{label}: </span>
            <SelectValue>{shown}</SelectValue>
          </span>
        </SelectTrigger>
        <SelectContent>
          {BASES.filter((option) => !visitor || option !== 'character').map((option) => (
            <SelectItem key={option} value={option}>
              {t(`fittings.skillOverrides.base.${option}`)}
            </SelectItem>
          ))}
          {open && characterId !== null && plans && plans.length > 0 && (
            <>
              <SelectSeparator />
              <PlanChoices characterId={characterId} plans={plans} />
            </>
          )}
          <SelectSeparator />
          <SelectItem value={CUSTOM_ENTRY}>{t('fittings.skillOverrides.custom')}</SelectItem>
        </SelectContent>
      </Select>
      <CustomLevelsModal open={editing} onClose={() => setEditing(false)} />
    </>
  );
}
