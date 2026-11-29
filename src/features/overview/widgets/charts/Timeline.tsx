import { KIND_FILL } from '@/components/ui/kindTone';
import { cx } from '@/lib/cx';
import { ganttBar, ganttNowPercent } from './geometry';
import type { TimelineChartModel, TimelineMarkModel } from './types';

const ROW_REM = 1.25;
const LABEL_FLIP_PERCENT = 70;
const TICK_LABEL_MAX_PERCENT = 90;

const percentOf = (ms: number, axis: TimelineChartModel['axis']) =>
  ganttNowPercent({ ...axis, now: ms });

const laneHeight = (rows: number) => `${Math.max(1, rows) * ROW_REM}rem`;

function Mark({
  mark,
  clock,
  axis,
  labelled,
}: {
  mark: TimelineMarkModel;
  clock: TimelineChartModel['lanes'][number]['clock'];
  axis: TimelineChartModel['axis'];
  labelled: boolean;
}) {
  if (mark.startMs !== undefined) {
    const bar = ganttBar(mark.startMs, mark.atMs, axis);
    return (
      <i
        data-mark="bar"
        className={cx(
          'absolute block h-3 overflow-hidden rounded-[2px] px-1 text-[0.625rem] leading-3 font-semibold not-italic text-bg',
          KIND_FILL[clock]
        )}
        style={{
          left: `${bar.left}%`,
          width: `${bar.width}%`,
          top: `${mark.row * ROW_REM + 0.25}rem`,
        }}
      >
        <span className="block truncate">{mark.label}</span>
      </i>
    );
  }
  const left = percentOf(mark.atMs, axis);
  const labelBefore = left > LABEL_FLIP_PERCENT;
  return (
    <span
      data-mark="moment"
      className={cx('absolute flex h-5 items-center', labelBefore && 'flex-row-reverse')}
      style={{
        ...(labelBefore ? { right: `${100 - left}%` } : { left: `${left}%` }),
        top: `${mark.row * ROW_REM}rem`,
      }}
    >
      <i
        className={cx(
          'block size-2 rotate-45',
          labelBefore ? 'translate-x-1/2' : '-translate-x-1/2',
          KIND_FILL[clock]
        )}
      />
      {labelled && (
        <span
          className={cx(
            'max-w-[9rem] truncate text-[0.625rem] text-text',
            labelBefore ? 'pr-0.5' : 'pl-0.5'
          )}
        >
          {mark.label}
        </span>
      )}
    </span>
  );
}

export function Timeline({ model }: { model: TimelineChartModel }) {
  const now = ganttNowPercent(model.axis);
  return (
    <div aria-hidden="true" className="grid grid-cols-[minmax(0,5.5rem)_1fr] gap-x-2 text-xs">
      <span />
      <span className="relative block h-4 text-[0.6875rem] text-text-dim">
        {model.ticks
          .filter((tick) => percentOf(tick.atMs, model.axis) <= TICK_LABEL_MAX_PERCENT)
          .map((tick) => (
            <span
              key={tick.key}
              className="absolute top-0 truncate pl-1"
              style={{ left: `${percentOf(tick.atMs, model.axis)}%` }}
            >
              {tick.label}
            </span>
          ))}
      </span>
      <span className="grid">
        {model.lanes.map((lane) => (
          <span
            key={lane.key}
            className="grid content-start text-text-dim"
            style={{ height: laneHeight(lane.rows) }}
          >
            <span className="flex h-5 items-center truncate">{lane.label}</span>
            {lane.more && <span className="truncate text-[0.6875rem]">{lane.more}</span>}
          </span>
        ))}
      </span>
      <span className="relative grid">
        {model.bands.map((band) => (
          <i
            key={band.fromMs}
            data-band
            className="absolute inset-y-0 block bg-line-bright/20"
            style={{
              left: `${percentOf(band.fromMs, model.axis)}%`,
              width: `max(2px, ${percentOf(band.toMs, model.axis) - percentOf(band.fromMs, model.axis)}%)`,
            }}
          />
        ))}
        {model.ticks.map((tick) => (
          <i
            key={tick.key}
            className="absolute inset-y-0 block border-l border-line"
            style={{ left: `${percentOf(tick.atMs, model.axis)}%` }}
          />
        ))}
        {model.lanes.map((lane) => (
          <span
            key={lane.key}
            className="relative block overflow-hidden border-b border-line/50"
            style={{ height: laneHeight(lane.rows) }}
          >
            {lane.marks.map((mark) => (
              <Mark
                key={mark.key}
                mark={mark}
                clock={lane.clock}
                axis={model.axis}
                labelled={lane.marks.find((other) => other.row === mark.row) === mark}
              />
            ))}
          </span>
        ))}
        <i
          className="absolute -inset-y-1 block border-l-2 border-accent"
          style={{ left: `${now}%` }}
        />
      </span>
      <span />
      <span className="relative block h-4 text-[0.6875rem] text-text-dim">
        <span
          className="absolute text-accent"
          style={{ left: `${Math.min(Math.max(now, 4), 96)}%`, transform: 'translateX(-50%)' }}
        >
          {model.nowLabel}
        </span>
        {model.bands.length > 0 && (
          <span className="absolute right-0 flex items-center gap-1">
            <i className="block h-2 w-3 bg-line-bright/20" />
            {model.bandLabel}
          </span>
        )}
      </span>
    </div>
  );
}
