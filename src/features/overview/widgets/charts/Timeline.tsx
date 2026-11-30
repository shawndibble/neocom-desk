import type { PlacedSpan } from '@/engine/timeline';
import { clamp } from '@/engine/math';
import { Tooltip } from '@/components/ui/Tooltip';
import { cx } from '@/lib/cx';
import { axisPercent, ganttBar, ganttNowPercent } from './geometry';
import { toneColor } from './palette';
import type { ChartTone, TimelineChartModel, TimelineTrackModel } from './types';

const ROW_REM = 1.25;
const LABEL_FLIP_PERCENT = 70;
const LONG_LANE_LABEL = 14;
const TICK_LABEL_MAX_PERCENT = 90;
const BAR_LABEL_MIN_PERCENT = 8;

interface Row {
  track: TimelineTrackModel;
  label: string | null;
}

const rowsOf = (model: TimelineChartModel): Row[] =>
  model.lanes.flatMap((lane) => [
    { track: lane, label: lane.label },
    ...(lane.tracks ?? []).map((track) => ({ track, label: null })),
  ]);

const trackNotes = (track: TimelineTrackModel) =>
  (['detail', 'more'] as const).flatMap((key) => {
    const text = track[key];
    return text === undefined ? [] : [{ key, text }];
  });

const rowHeight = ({ track, label }: Row) =>
  `${Math.max((label === null ? 0 : 1) + trackNotes(track).length, track.rows) * ROW_REM}rem`;

function Mark({
  mark,
  color,
  axis,
  labelled,
}: {
  mark: PlacedSpan;
  color: ChartTone;
  axis: TimelineChartModel['axis'];
  labelled: boolean;
}) {
  const top = `${mark.row * ROW_REM}rem`;
  if (mark.startMs !== undefined) {
    const bar = ganttBar(mark.startMs, mark.atMs, axis);
    return (
      <Tooltip content={mark.label}>
        <i
          data-mark="bar"
          className={cx(
            'absolute mt-0.5 block h-4 overflow-hidden rounded-[2px] px-1 text-[0.6875rem] leading-4 font-semibold not-italic text-bg',
            bar.clippedStart && 'rounded-l-none',
            bar.clippedEnd && 'rounded-r-none'
          )}
          style={{
            left: `${bar.left}%`,
            width: `${bar.width}%`,
            top,
            backgroundColor: toneColor(color),
          }}
        >
          {bar.width >= BAR_LABEL_MIN_PERCENT && (
            <span className="block truncate">{mark.label}</span>
          )}
        </i>
      </Tooltip>
    );
  }
  const left = axisPercent(mark.atMs, axis);
  const before = left > LABEL_FLIP_PERCENT;
  return (
    <Tooltip content={mark.label}>
      <span
        data-mark="moment"
        className={cx('absolute flex h-5 items-center', before && 'flex-row-reverse')}
        style={{ ...(before ? { right: `${100 - left}%` } : { left: `${left}%` }), top }}
      >
        <i
          className={cx('block size-2 rotate-45', before ? 'translate-x-1/2' : '-translate-x-1/2')}
          style={{ backgroundColor: toneColor(color) }}
        />
        {labelled && (
          <span
            className={cx(
              'max-w-[9rem] truncate text-[0.6875rem] text-text',
              before ? 'pr-0.5' : 'pl-0.5'
            )}
          >
            {mark.label}
          </span>
        )}
      </span>
    </Tooltip>
  );
}

const firstMomentPerRow = (marks: readonly PlacedSpan[]) =>
  new Set(
    marks
      .filter((mark) => mark.startMs === undefined)
      .filter((mark, i, moments) => moments.findIndex((m) => m.row === mark.row) === i)
      .map((mark) => mark.key)
  );

export function Timeline({ model }: { model: TimelineChartModel }) {
  const now = ganttNowPercent(model.axis);
  const at = (ms: number) => axisPercent(ms, model.axis);
  const rows = rowsOf(model);
  const grouped = model.lanes.some(
    (lane) =>
      (lane.tracks?.length ?? 0) > 0 ||
      lane.label.length > LONG_LANE_LABEL ||
      (lane.detail?.length ?? 0) > LONG_LANE_LABEL
  );
  return (
    <div
      aria-hidden="true"
      className={cx(
        'grid grid-cols-[minmax(0,5.5rem)_1fr] gap-x-2 text-xs',
        grouped && 'md:grid-cols-[minmax(0,8.5rem)_1fr]'
      )}
    >
      <span />
      <span className="relative block h-4 text-[0.6875rem] text-text-dim">
        {model.ticks
          .filter((tick) => at(tick.atMs) <= TICK_LABEL_MAX_PERCENT)
          .map((tick) => (
            <span
              key={tick.key}
              className="absolute top-0 truncate pl-1"
              style={{ left: `${at(tick.atMs)}%` }}
            >
              {tick.label}
            </span>
          ))}
      </span>
      <span className="grid content-start">
        {rows.map((row) => (
          <span
            key={row.track.key}
            className="grid content-start text-text-dim"
            style={{ height: rowHeight(row) }}
          >
            {row.label !== null && (
              <span className="flex h-5 items-center truncate">{row.label}</span>
            )}
            {trackNotes(row.track).map((note) => (
              <span key={note.key} className="flex h-5 items-center truncate text-[0.6875rem]">
                {note.text}
              </span>
            ))}
          </span>
        ))}
        {model.moreLanes && (
          <span className="truncate text-[0.6875rem] text-text-dim">{model.moreLanes}</span>
        )}
      </span>
      <span className="relative grid content-start">
        {model.bands.map((band) => (
          <i
            key={band.fromMs}
            data-band
            className="absolute inset-y-0 block bg-line-bright/20"
            style={{
              left: `${at(band.fromMs)}%`,
              width: `max(2px, ${at(band.toMs) - at(band.fromMs)}%)`,
            }}
          />
        ))}
        {model.ticks.map((tick) => (
          <i
            key={tick.key}
            className="absolute inset-y-0 block border-l border-line"
            style={{ left: `${at(tick.atMs)}%` }}
          />
        ))}
        {rows.map((row) => {
          const { track } = row;
          const labelled = firstMomentPerRow(track.marks);
          return (
            <span
              key={track.key}
              data-lane
              className="relative block overflow-hidden border-b border-line/50"
              style={{ height: rowHeight(row) }}
            >
              {track.marks.map((mark) => (
                <Mark
                  key={mark.key}
                  mark={mark}
                  color={track.color}
                  axis={model.axis}
                  labelled={labelled.has(mark.key)}
                />
              ))}
            </span>
          );
        })}
        <i
          className="absolute -inset-y-1 block border-l-2 border-accent"
          style={{ left: `${now}%` }}
        />
      </span>
      <span />
      <span className="relative block h-4 text-[0.6875rem] text-text-dim">
        <span
          className="absolute text-accent"
          style={{ left: `${clamp(now, 4, 96)}%`, transform: 'translateX(-50%)' }}
        >
          {model.nowLabel}
        </span>
        {(model.bands.length > 0 || model.bandsHidden) && (
          <span className="absolute right-0 flex items-center gap-1">
            {model.bands.length > 0 && <i className="block h-2 w-3 bg-line-bright/20" />}
            {model.bandLabel}
          </span>
        )}
      </span>
    </div>
  );
}
