import { useTranslation } from 'react-i18next';
import { sum } from '@/engine/math';
import { formatMonthYear } from '@/lib/formatDateTick';
import type { SystemMonth } from '@/lib/zkillboard';
import { ActivityByHour } from './ActivityByHour';
import { BarChart } from './BarChart';
import { InfoSection } from './InfoSection';
import { useSystemStats } from './useSystemStats';
import { ZkillGate } from './ZkillGate';

function monthLabel(month: SystemMonth): string {
  return formatMonthYear(month.year, month.month);
}

export function PatternSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const load = useSystemStats(systemId);
  return (
    <InfoSection title={t('placeInfo.system.pattern')} meta={t('placeInfo.system.zkillSource')}>
      <ZkillGate load={load}>
        {(stats) => {
          const monthly = stats.months.map((m) => m.ships);
          return (
            <div className="space-y-3">
              {stats.hourOfDay && <ActivityByHour hourOfDay={stats.hourOfDay} />}
              {stats.months.length > 1 && (
                <div>
                  <p className="mb-1.5 text-[0.6875rem] text-text-dim">
                    {t('placeInfo.system.monthsTitle')}
                  </p>
                  <BarChart
                    counts={monthly}
                    label={t('placeInfo.system.monthsLabel', {
                      count: sum(monthly),
                    })}
                    startLabel={monthLabel(stats.months[0]!)}
                    endLabel={monthLabel(stats.months.at(-1)!)}
                  />
                </div>
              )}
            </div>
          );
        }}
      </ZkillGate>
    </InfoSection>
  );
}
