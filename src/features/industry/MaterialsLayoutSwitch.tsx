import { useTranslation } from 'react-i18next';
import { SegmentedControl, eyebrowClassName } from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { MATERIALS_LAYOUTS, useMaterialsLayout, type MaterialsLayout } from './materialsLayout';

export function MaterialsLayoutSwitch({
  viewKey = 'industry.layout.views',
}: {
  viewKey?: 'industry.layout.views' | 'industry.groupViews';
}) {
  const { t } = useTranslation();
  const layout = useMaterialsLayout((state) => state.value);
  const setLayout = useMaterialsLayout((state) => state.setValue);
  useHydratedStore(useMaterialsLayout);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={eyebrowClassName}>{t('industry.layout.label')}</span>
      <SegmentedControl<MaterialsLayout>
        label={t('industry.layout.label')}
        size="sm"
        options={MATERIALS_LAYOUTS.map((value) => ({
          value,
          label: t(`${viewKey}.${value}`),
        }))}
        value={layout}
        onChange={(next) => void setLayout(next)}
      />
    </div>
  );
}
