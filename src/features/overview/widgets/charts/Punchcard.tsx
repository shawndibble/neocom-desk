import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { useTimeZone } from '@/lib/timeFormat';
import { useNow } from '@/lib/useNow';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { dotFraction, PUNCHCARD_HOURS, punchcardMax } from './punchcardGeometry';
import { punchcardTip } from './tipContent';
import type { PunchcardChartModel } from './types';

const LABEL_REM = 2.25;
const DOT_FILL = 0.84;
const HOURS = Array.from({ length: PUNCHCARD_HOURS }, (_, hour) => hour);

const gridStyle = {
  gridTemplateColumns: `${LABEL_REM}rem repeat(${PUNCHCARD_HOURS}, minmax(0, 1fr))`,
  '--cell': `min(1.25rem, calc((100cqw - ${LABEL_REM}rem) / ${PUNCHCARD_HOURS}))`,
} as CSSProperties;

const dotSize = (size: number) => `max(0.1875rem, calc(var(--cell) * ${size * DOT_FILL}))`;

function SlotTip({
  values,
  row,
  hour,
  onClose,
}: {
  values: PunchcardChartModel['values'];
  row: number;
  hour: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const now = useNow();
  return <MarkTip tip={punchcardTip(values, row, hour, timeZone, now, t)} onClose={onClose} />;
}

export function Punchcard({ model }: { model: PunchcardChartModel }) {
  const { active, bind, close } = useMarkTip();
  const max = punchcardMax(model.values);
  const color = toneColor(model.color);
  const downtime = (hour: number) => hour === model.downtime?.hour;
  return (
    <div aria-hidden="true" className="@container text-[0.6875rem] text-text-dim">
      <div className="grid" style={gridStyle}>
        {model.rows.map((row, r) => (
          <div key={row.key} data-row={row.key} className="contents">
            <span className="flex h-[max(0.875rem,var(--cell))] items-center truncate pr-1">
              {row.label}
            </span>
            {HOURS.map((hour) => {
              const value = model.values[r]?.[hour] ?? 0;
              const size = dotFraction(value, max);
              return (
                <span
                  key={hour}
                  {...bind(`${r}:${hour}`)}
                  data-cell={hour}
                  data-downtime={downtime(hour) || undefined}
                  className={cx(
                    'relative flex h-[max(0.875rem,var(--cell))] items-center justify-center',
                    downtime(hour) && 'bg-line-bright/20'
                  )}
                >
                  {size > 0 ? (
                    <i
                      data-dot={size}
                      className="block shrink-0 rounded-full"
                      style={{
                        width: dotSize(size),
                        height: dotSize(size),
                        backgroundColor: color,
                      }}
                    />
                  ) : (
                    <i data-empty className="block size-0.5 rounded-full bg-line" />
                  )}
                  {active === `${r}:${hour}` && (
                    <SlotTip values={model.values} row={r} hour={hour} onClose={close} />
                  )}
                </span>
              );
            })}
          </div>
        ))}
        <span className="h-4" style={{ gridColumn: 1, gridRow: model.rows.length + 1 }} />
        {model.hourLabels.map((tick) => (
          <span
            key={tick.hour}
            className="h-4 justify-self-center pt-0.5 leading-none whitespace-nowrap tabular-nums"
            style={{ gridColumn: tick.hour + 2, gridRow: model.rows.length + 1 }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      {model.downtime && (
        <span className="mt-0.5 flex items-center justify-end gap-1">
          <i className="block h-2 w-3 bg-line-bright/20" />
          {model.downtime.label}
        </span>
      )}
    </div>
  );
}
