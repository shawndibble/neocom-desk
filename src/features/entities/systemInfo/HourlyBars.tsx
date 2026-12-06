import { useTranslation } from 'react-i18next';
import { sum } from '@/engine/math';
import { formatNumber } from '@/lib/numberLocale';

export function HourlyBars({ counts }: { counts: readonly number[] }) {
  const { t } = useTranslation();
  const peak = Math.max(...counts, 1);
  return (
    <div>
      <div
        role="img"
        aria-label={t('placeInfo.system.barsLabel', { count: formatNumber(sum(counts)) })}
        className="flex h-10 items-end gap-px"
      >
        {counts.map((count, i) => (
          <div
            key={i}
            className={
              count === 0
                ? 'flex-1 bg-line'
                : i === counts.length - 1
                  ? 'flex-1 bg-accent'
                  : 'flex-1 bg-accent-dim'
            }
            style={{ height: count === 0 ? 2 : `${Math.max(6, (count / peak) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.6875rem] text-text-dim" aria-hidden="true">
        <span>{t('placeInfo.system.barsStart')}</span>
        <span>{t('placeInfo.system.barsEnd')}</span>
      </div>
    </div>
  );
}
