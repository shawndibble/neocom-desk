import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { seenBuffs, type BuffValue } from '@/engine/fittings/commandBursts';
import { MAX_PROJECTED_SHIPS, type EffectGroup } from '@/engine/fittings/effectGroups';
import { applyImplantBasis, defaultImplantBasis } from '@/engine/fittings/implantBasis';
import { buildAllVProfile } from '@/engine/fittings/pilotProfile';
import type { Fitting } from '@/engine/fittings/types';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { loadSkills } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { computeOutgoing } from './dogmaFittingEngine';
import { EffectGroupBar } from './EffectGroupBar';
import { ProjectedSourceRow } from './ProjectedSourceRow';
import { SeenBurstsSection } from './SeenBurstsSection';
import { StatGroup, StatNote, StatRows } from './StatFacts';
import { useProjectedSources, type ProjectedSource } from './statsConditions';
import { useFittingChoices } from './useFittingChoices';

const SAME_STRENGTH = 0.05;

async function projectionOf(id: string, name: string, fitting: Fitting): Promise<ProjectedSource> {
  const allV = buildAllVProfile((await loadSkills()).map((skill) => skill.typeID));
  const pilot = applyImplantBasis(allV, fitting.implantSet, defaultImplantBasis(fitting));
  return { id, name, count: 1, ...(await computeOutgoing(fitting, pilot)) };
}

function notUsedBy(
  t: Translate,
  landed: readonly BuffValue[] | undefined,
  sources: readonly ProjectedSource[],
  typed: readonly BuffValue[]
) {
  const same = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) < SAME_STRENGTH;
  return (buffId: number, value: number): string | undefined => {
    const won = landed?.find((buff) => buff.id === buffId);
    if (!won || Math.abs(won.value) <= Math.abs(value) + SAME_STRENGTH) return undefined;
    const has = (buffs: readonly BuffValue[]) =>
      buffs.some((buff) => buff.id === buffId && same(buff.value, won.value));
    const name =
      sources.find((source) => has(source.projection.buffs))?.name ??
      (has(typed) ? t('fittings.projected.seen.you') : null);
    return name
      ? t('fittings.projected.notUsedBy', { name, value: fixed1(Math.abs(won.value)) })
      : t('fittings.projected.notUsed');
  };
}

export function ProjectedEffectsPanel({
  typeName,
  landedBuffs,
}: {
  typeName: (typeId: number) => string;
  landedBuffs?: readonly BuffValue[];
}) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const sources = useProjectedSources((state) => state.sources);
  const seen = useProjectedSources((state) => state.seen);
  const groupId = useProjectedSources((state) => state.groupId);
  const setSources = useProjectedSources((state) => state.setSources);
  const setSeen = useProjectedSources((state) => state.setSeen);
  const setGroupId = useProjectedSources((state) => state.setGroupId);
  const [failed, setFailed] = useState<string | null>(null);
  const choices = useFittingChoices(characterId);
  const isFree = (choice: { id: string }) => !sources.some((source) => source.id === choice.id);
  const groups = [
    {
      key: 'saved',
      heading: t('fittings.myFittings.title'),
      options: choices.saved.filter(isFree),
    },
    {
      key: 'inGame',
      heading: t('fittings.start.tabInGame'),
      options: choices.inGame.filter(isFree),
    },
  ].filter((group) => group.options.length > 0);
  const label = t('fittings.projected.add');
  const notUsed = notUsedBy(t, landedBuffs, sources, seenBuffs(seen));

  const update = (change: (current: ProjectedSource[]) => ProjectedSource[]) =>
    setSources(change(useProjectedSources.getState().sources));

  async function add(id: string) {
    const choice = choices.all.find((c) => c.id === id);
    if (!choice) return;
    setFailed(null);
    try {
      const picked = await choices.resolve(id);
      if (picked === null) throw new Error('unreadable');
      const source = await projectionOf(id, picked.name, picked.fitting);
      update((current) =>
        current.some((s) => s.id === source.id) ? current : [...current, source]
      );
    } catch {
      setFailed(t('fittings.projected.failed', { name: choice.name }));
    }
  }

  async function load(group: EffectGroup | null) {
    setFailed(null);
    if (group === null) {
      setGroupId(null);
      return;
    }
    const loaded = await Promise.all(
      group.fittings.map(async (fitting) => {
        try {
          const picked = await choices.resolve(fitting.id);
          if (picked === null) return null;
          const source = await projectionOf(fitting.id, picked.name, picked.fitting);
          return { ...source, count: fitting.count };
        } catch {
          return null;
        }
      })
    );
    useProjectedSources.setState({
      sources: loaded.filter((source) => source !== null),
      seen: group.seen,
      groupId: group.id,
    });
    const missing = group.fittings.filter((_, index) => loaded[index] === null);
    if (missing.length > 0)
      setFailed(
        t('fittings.projected.group.missing', { names: missing.map((f) => f.name).join(', ') })
      );
  }

  const setCount = (id: string, count: number) =>
    update((current) =>
      current.map((s) =>
        s.id === id ? { ...s, count: Math.min(MAX_PROJECTED_SHIPS, Math.max(1, count)) } : s
      )
    );

  return (
    <div className="space-y-3">
      <EffectGroupBar
        sources={sources}
        seen={seen}
        groupId={groupId}
        onLoad={(group) => void load(group)}
        onSaved={setGroupId}
      />
      <StatGroup label={t('fittings.projected.ships')}>
        {sources.length === 0 ? (
          <StatNote>{t('fittings.projected.none')}</StatNote>
        ) : (
          <StatRows>
            {sources.map((source) => (
              <ProjectedSourceRow
                key={source.id}
                source={source}
                typeName={typeName}
                notUsed={notUsed}
                onCount={(count) => setCount(source.id, count)}
                onRemove={() => update((current) => current.filter((s) => s.id !== source.id))}
              />
            ))}
          </StatRows>
        )}
        {characterId === null || (choices.ready && choices.all.length === 0) ? (
          <StatNote>{t('fittings.projected.needsCharacter')}</StatNote>
        ) : (
          groups.length > 0 && (
            <Select key={sources.length} onValueChange={(id) => void add(id)}>
              <SelectTrigger aria-label={label} size="sm" className="w-full sm:w-64">
                <SelectValue placeholder={t('fittings.projected.addPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {groups.map((group) => (
                  <SelectGroup key={group.key}>
                    <SelectLabel>{group.heading}</SelectLabel>
                    {group.options.map((choice) => (
                      <SelectItem key={choice.id} value={choice.id}>
                        {choice.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          )
        )}
        {failed && <StatNote tone="danger">{failed}</StatNote>}
      </StatGroup>
      <SeenBurstsSection seen={seen} onChange={setSeen} notUsed={notUsed} />
      <StatNote>{t('fittings.projected.hint')}</StatNote>
    </div>
  );
}
