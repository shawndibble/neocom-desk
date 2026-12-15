import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { timelineSegments, type AttendanceRow, type TimeWindow } from '@/engine/fleets/opView';
import { useFleetClock } from './useFleetClock';

export function Timeline({
  pilot,
  row,
  gaps,
  window,
}: {
  pilot: string;
  row: AttendanceRow;
  gaps: readonly TimeWindow[];
  window: TimeWindow;
}) {
  const { t } = useTranslation();
  const clock = useFleetClock();
  const merged = row.spans.reduce<TimeWindow[]>((all, span) => {
    const last = all.at(-1);
    if (last && last.to === span.from) all[all.length - 1] = { from: last.from, to: span.to };
    else all.push({ from: span.from, to: span.to });
    return all;
  }, []);
  const times = [
    t('fleets.attendance.inFleetTimes', { times: clock.ranges(merged) }),
    ...(gaps.length > 0 ? [t('fleets.attendance.gapTimes', { times: clock.ranges(gaps) })] : []),
  ].join('. ');
  return (
    <Tooltip content={times} openOnTap>
      <span
        role="img"
        aria-label={`${pilot}: ${times}`}
        className="relative block h-2 w-40 rounded-xs bg-panel-2 max-sm:w-full"
      >
        {timelineSegments(row.spans, gaps, window).map((segment) => (
          <span
            key={`${segment.kind}:${segment.from}`}
            className={`absolute inset-y-0 rounded-xs ${
              segment.kind === 'fleet'
                ? 'bg-accent'
                : 'border border-dashed border-warning bg-transparent'
            }`}
            style={{ left: `${segment.from}%`, width: `${segment.width}%` }}
          />
        ))}
      </span>
    </Tooltip>
  );
}
