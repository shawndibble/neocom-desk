import type { CSSProperties } from 'react';
import {
  calendarLayout,
  calendarScale,
  calendarStep,
  CALENDAR_ROWS,
  scaleFor,
} from './calendarGeometry';
import { CHART_COLOR, toneColor } from './palette';
import type { CalendarHeatmapChartModel } from './types';

const LABEL_REM = 1.75;
const GAP_REM = 0.1875;
const MAX_CELL_REM = 1.125;
const STEP_OPACITY = [1, 0.3, 0.5, 0.75, 1];
const LEGEND_STEPS = [1, 2, 3, 4];

const gridStyle = (weeks: number) =>
  ({
    gap: `${GAP_REM}rem`,
    gridTemplateColumns: `${LABEL_REM}rem repeat(${weeks}, var(--cell))`,
    gridTemplateRows: `auto repeat(${CALENDAR_ROWS}, var(--cell))`,
    '--cell': `min(${MAX_CELL_REM}rem, calc((100cqw - ${LABEL_REM}rem - ${weeks * GAP_REM}rem) / ${weeks}))`,
  }) as CSSProperties;

const DIVERGING_SWATCH = `linear-gradient(135deg, ${CHART_COLOR.iskPos} 50%, ${CHART_COLOR.iskNeg} 50%)`;

export function CalendarHeatmap({ model }: { model: CalendarHeatmapChartModel }) {
  const { cells, weeks } = calendarLayout(model.days, model.weekStartsOn);
  const scale = calendarScale(
    model.days.map((day) => day.value),
    model.diverging
  );
  const tone = toneColor(model.color ?? 'accent');
  const fill = (value: number) => {
    if (!model.diverging) return tone;
    return value < 0 ? CHART_COLOR.iskNeg : CHART_COLOR.iskPos;
  };
  return (
    <div aria-hidden="true" className="@container text-[0.6875rem] text-text-dim">
      <div className="grid justify-start" style={gridStyle(Math.max(1, weeks))}>
        {model.monthLabels.map((month) => (
          <span
            key={month.col}
            className="justify-self-start leading-none whitespace-nowrap"
            style={{ gridColumn: month.col + 2, gridRow: 1 }}
          >
            {month.label}
          </span>
        ))}
        {model.weekdayLabels.map((day) => (
          <span
            key={day.row}
            className="flex items-center truncate leading-none"
            style={{ gridColumn: 1, gridRow: day.row + 2 }}
          >
            {day.label}
          </span>
        ))}
        {cells.map((cell) => {
          const place = { gridColumn: cell.col + 2, gridRow: cell.row + 2 };
          if (cell.value === null) {
            return (
              <i
                key={cell.key}
                data-empty
                className="block rounded-[0.125rem] border border-line"
                style={place}
              />
            );
          }
          const step = calendarStep(cell.value, scaleFor(cell.value, scale));
          return (
            <i
              key={cell.key}
              data-step={step}
              data-sign={model.diverging && cell.value < 0 ? 'neg' : undefined}
              className={
                step === 0 ? 'block rounded-[0.125rem] bg-line' : 'block rounded-[0.125rem]'
              }
              style={
                step === 0
                  ? place
                  : { ...place, backgroundColor: fill(cell.value), opacity: STEP_OPACITY[step] }
              }
            />
          );
        })}
      </div>
      <span className="mt-1 flex items-center gap-1">
        <span>{model.legend.less}</span>
        {LEGEND_STEPS.map((step) => (
          <i
            key={step}
            className="block size-2.5 rounded-[0.125rem]"
            style={{
              background: model.diverging ? DIVERGING_SWATCH : tone,
              opacity: STEP_OPACITY[step],
            }}
          />
        ))}
        <span>{model.legend.more}</span>
      </span>
    </div>
  );
}
