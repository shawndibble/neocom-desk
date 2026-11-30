import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calendarLayout,
  calendarScale,
  calendarStep,
  CALENDAR_CELL_MAX_REM,
  CALENDAR_GAP_REM,
  CALENDAR_LABEL_REM,
  CALENDAR_ROWS,
  scaleFor,
} from './calendarGeometry';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { CHART_COLOR, toneColor } from './palette';
import { calendarTip } from './tipContent';
import type { CalendarHeatmapChartModel } from './types';

const STEP_OPACITY = [1, 0.3, 0.5, 0.75, 1];
const LEGEND_STEPS = [1, 2, 3, 4];

const gridStyle = (weeks: number) =>
  ({
    gap: `${CALENDAR_GAP_REM}rem`,
    gridTemplateColumns: `${CALENDAR_LABEL_REM}rem repeat(${weeks}, var(--cell))`,
    gridTemplateRows: `auto repeat(${CALENDAR_ROWS}, var(--cell))`,
    '--cell': `min(${CALENDAR_CELL_MAX_REM}rem, calc((100cqw - ${CALENDAR_LABEL_REM}rem - ${weeks * CALENDAR_GAP_REM}rem) / ${weeks}))`,
  }) as CSSProperties;

const LOSS_MARK =
  'linear-gradient(to top right, transparent calc(50% - 0.75px), var(--color-panel) calc(50% - 0.75px) calc(50% + 0.75px), transparent calc(50% + 0.75px))';

const tint = (color: string, step: number) =>
  `color-mix(in oklab, ${color} ${STEP_OPACITY[step]! * 100}%, transparent)`;

function Swatch({ color, step = 4, loss }: { color: string; step?: number; loss?: boolean }) {
  return (
    <i
      data-swatch={loss ? 'loss' : undefined}
      className="block size-2.5 rounded-[0.125rem]"
      style={{ backgroundColor: tint(color, step), backgroundImage: loss ? LOSS_MARK : undefined }}
    />
  );
}

export function CalendarHeatmap({ model }: { model: CalendarHeatmapChartModel }) {
  const { cells, weeks } = calendarLayout(model.days, model.weekStartsOn);
  const diverging = model.scale.kind === 'diverging';
  const scale = calendarScale(
    model.days.map((day) => day.value),
    diverging
  );
  const { t } = useTranslation();
  const { active, bind, close } = useMarkTip();
  const tone = model.scale.kind === 'single' ? toneColor(model.scale.color) : CHART_COLOR.neutral;
  const fill = (value: number) => {
    if (!diverging) return tone;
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
          const loss = diverging && cell.value < 0;
          const value = cell.value;
          return (
            <i
              key={cell.key}
              {...bind(cell.key)}
              data-step={step}
              data-sign={loss ? 'neg' : undefined}
              className={
                step === 0
                  ? 'relative block rounded-[0.125rem] bg-line'
                  : 'relative block rounded-[0.125rem]'
              }
              style={
                step === 0
                  ? place
                  : {
                      ...place,
                      backgroundColor: tint(fill(cell.value), step),
                      backgroundImage: loss ? LOSS_MARK : undefined,
                    }
              }
            >
              {active === cell.key && (
                <MarkTip tip={calendarTip({ ...cell, value }, model.scale, t)} onClose={close} />
              )}
            </i>
          );
        })}
      </div>
      <span className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5">
        <span>{model.legend.less}</span>
        {LEGEND_STEPS.map((step) => (
          <Swatch key={step} color={tone} step={step} />
        ))}
        <span>{model.legend.more}</span>
        {model.scale.kind === 'diverging' && (
          <>
            <span className="ml-2 flex items-center gap-1">
              <Swatch color={CHART_COLOR.iskPos} />
              {model.scale.gain}
            </span>
            <span className="ml-1 flex items-center gap-1">
              <Swatch color={CHART_COLOR.iskNeg} loss />
              {model.scale.loss}
            </span>
          </>
        )}
      </span>
    </div>
  );
}
