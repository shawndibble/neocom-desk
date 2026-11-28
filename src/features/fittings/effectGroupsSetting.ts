import { parseEffectGroups, type EffectGroup } from '@/engine/fittings/effectGroups';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const useEffectGroups = createLocalSetting<EffectGroup[]>({
  key: 'fittings.effectGroups',
  defaultValue: [],
  parse: parseEffectGroups,
});

function changeGroups(change: (groups: EffectGroup[]) => EffectGroup[]) {
  const { value, setValue } = useEffectGroups.getState();
  void setValue(change(value));
}

export function upsertEffectGroup(group: EffectGroup) {
  changeGroups((groups) =>
    groups.some((g) => g.id === group.id)
      ? groups.map((g) => (g.id === group.id ? group : g))
      : [...groups, group]
  );
}

export function removeEffectGroup(id: string) {
  changeGroups((groups) => groups.filter((g) => g.id !== id));
}

export function restoreEffectGroup(group: EffectGroup, index: number) {
  changeGroups((groups) => [...groups.slice(0, index), group, ...groups.slice(index)]);
}
