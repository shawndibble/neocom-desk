import { useTranslation } from 'react-i18next';
import { formatCountdown } from '@/lib/duration';
import { formatLocalDateTime } from '@/lib/localDate';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';

export function BusyUntil({ endMs }: { endMs: number }) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const remaining = Math.max(0, (endMs - now) / 1000);
  return (
    <span className="text-[0.6875rem] text-warning tabular-nums">
      {t('industry.ownedBlueprintsInJobUntil', {
        time: formatLocalDateTime(new Date(endMs)),
        remaining: formatCountdown(remaining),
      })}
    </span>
  );
}
