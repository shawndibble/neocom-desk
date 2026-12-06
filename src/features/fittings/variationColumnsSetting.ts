import { createLocalSetting } from '@/lib/useLocalSetting';

export const useHiddenVariationColumns = createLocalSetting<readonly string[]>({
  key: 'fittingVariationHiddenColumns',
  defaultValue: [],
  parse: (raw) =>
    Array.isArray(raw) && raw.every((id) => typeof id === 'string') ? (raw as string[]) : null,
});
