import { parseEffectGroups, type EffectGroup } from '@/engine/fittings/effectGroups';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const useEffectGroups = createLocalSetting<EffectGroup[]>({
  key: 'fittings.effectGroups',
  defaultValue: [],
  parse: parseEffectGroups,
});
