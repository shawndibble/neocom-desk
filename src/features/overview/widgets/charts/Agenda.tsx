import { eyebrowClassName, SEVERITY_TEXT } from '@/components/ui';
import { KIND_TEXT } from '@/components/ui/kindTone';
import { ICON_SIZE } from '@/components/ui/icons';
import { KIND_ICON } from '@/features/character/calendarKindIcons';
import { cx } from '@/lib/cx';
import { agendaTip } from './tipContent';
import { useMarkTip } from './useMarkTip';
import type { AgendaChartModel } from './types';

export function Agenda({ model, maxRows }: { model: AgendaChartModel; maxRows: number }) {
  const { bind, tip } = useMarkTip();
  const { days } = model.days.reduce<{ days: AgendaChartModel['days']; left: number }>(
    (acc, day) => {
      const rows = day.rows.slice(0, acc.left);
      return rows.length === 0
        ? acc
        : { days: [...acc.days, { ...day, rows }], left: acc.left - rows.length };
    },
    { days: [], left: maxRows }
  );
  return (
    <div aria-hidden="true" className="grid gap-1 text-xs">
      {days.map((day) => (
        <div key={day.key} className="grid">
          <span className={cx(eyebrowClassName, 'pb-0.5')}>{day.label}</span>
          {day.rows.map((row) => {
            const KindIcon = KIND_ICON[row.clock];
            return (
              <span
                key={row.key}
                {...bind(row.key, ({ t, now }) => agendaTip(row, now, t))}
                className="flex items-center gap-2 border-b border-line py-1 last:border-b-0"
              >
                <KindIcon size={ICON_SIZE.sm} className={cx('flex-none', KIND_TEXT[row.clock])} />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                <span className={cx('flex-none tabular-nums', SEVERITY_TEXT[row.tone])}>
                  {row.when}
                </span>
              </span>
            );
          })}
        </div>
      ))}
      {tip}
    </div>
  );
}
