import { useTranslation } from 'react-i18next';
import { DataAgeBadge } from '@/components/ui';
import { STALE_AFTER } from '@/esi/cache';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';

const AGE_SHOWN_AFTER = HOUR_MS + STALE_AFTER.default;

export function LastHourMeta({ fetchedAt }: { fetchedAt: Date | null | undefined }) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  return (
    <span className="inline-flex items-baseline gap-2">
      {t('placeInfo.system.lastHour')}
      {fetchedAt && now - fetchedAt.getTime() > AGE_SHOWN_AFTER && (
        <DataAgeBadge date={fetchedAt} alwaysVisible />
      )}
    </span>
  );
}
