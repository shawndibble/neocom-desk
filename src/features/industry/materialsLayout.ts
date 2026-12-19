import { createLocalSetting } from '@/lib/useLocalSetting';

export const MATERIALS_LAYOUT_SETTING_KEY = 'materialsLayout';

export type MaterialsLayout = 'sections' | 'tree' | 'run';

export const MATERIALS_LAYOUTS: readonly MaterialsLayout[] = ['sections', 'tree', 'run'];

export const useMaterialsLayout = createLocalSetting<MaterialsLayout>({
  key: MATERIALS_LAYOUT_SETTING_KEY,
  defaultValue: 'sections',
  parse: (raw) => MATERIALS_LAYOUTS.find((layout) => layout === raw) ?? null,
});
