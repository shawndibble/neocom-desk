import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import type { ActivityTag } from '@/components/ui/activityTone';

export function IndustryActivityPill({
  activity,
  className,
}: {
  activity: ActivityTag;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Pill activity={activity} className={className}>
      {t(`industry.activity.${activity}`)}
    </Pill>
  );
}
