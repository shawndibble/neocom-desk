import { useTranslation } from 'react-i18next';
import {
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  eyebrowClassName,
} from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useIsPhone } from '@/lib/useIsPhone';
import { MATERIALS_LAYOUTS, useMaterialsLayout, type MaterialsLayout } from './materialsLayout';

export function MaterialsLayoutSwitch({
  viewKey = 'industry.layout.views',
  inHeader = false,
}: {
  viewKey?: 'industry.layout.views' | 'industry.groupViews';
  inHeader?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const layout = useMaterialsLayout((state) => state.value);
  const setLayout = useMaterialsLayout((state) => state.setValue);
  useHydratedStore(useMaterialsLayout);
  const options = MATERIALS_LAYOUTS.map((value) => ({ value, label: t(`${viewKey}.${value}`) }));
  if (inHeader && phone) {
    return (
      <Select value={layout} onValueChange={(next) => void setLayout(next as MaterialsLayout)}>
        <SelectTrigger size="sm" aria-label={t('industry.layout.label')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={inHeader ? `${eyebrowClassName} max-lg:hidden` : eyebrowClassName}>
        {t('industry.layout.label')}
      </span>
      <SegmentedControl<MaterialsLayout>
        label={t('industry.layout.label')}
        size="sm"
        options={options}
        value={layout}
        onChange={(next) => void setLayout(next)}
      />
    </div>
  );
}
