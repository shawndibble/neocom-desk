import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlacedSpan } from '@/engine/timeline';
import { clamp } from '@/engine/math';
import { cx } from '@/lib/cx';
import { useElementWidth } from '@/lib/useElementWidth';
import { axisPercent, ganttBar, ganttNowPercent } from './geometry';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { barNameShows, labelledTicks, timelineStacks } from './timelineGeometry';
import { timelineTip } from './tipContent';
import type { ChartTone, TimelineChartModel, TimelineTrackModel } from './types';

const ROW_REM = 1.25;
const LABEL_FLIP_PERCENT = 70;
const LONG_LANE_LABEL = 14;
const TICK_LABEL_MAX_PERCENT = 90;

interface Row {
  track: TimelineTrackModel;
  label: string | null;
  lane: string;
}

const rowsOf = (model: TimelineChartModel): Row[] =>
  model.lanes.flatMap((lane) => [
    { track: lane, label: lane.label, lane: lane.label },
    ...(lane.tracks ?? []).map((track) => ({ track, label: null, lane: lane.label })),
  ]);

type TipBind = ReturnType<ReturnType<typeof useMarkTip>['bind']>;

const trackNotes = (track: TimelineTrackModel) =>
  (['detail', 'more'] as const).flatMap((key) => {
    const text = track[key];
    return text === undefined ? [] : [{ key, text }];
  });

const headerRows = ({ track, label }: Row, stacked: boolean) =>
  stacked && (label !== null || trackNotes(track).length > 0) ? 1 : 0;

const rowHeight = (row: Row, stacked: boolean) =>
  `${
    (stacked
      ? headerRows(row, true) + row.track.rows
      : Math.max((row.label === null ? 0 : 1) + trackNotes(row.track).length, row.track.rows)) *
    ROW_REM
  }rem`;

function LaneHeader({ row }: { row: Row }) {
  return (
    <span className="absolute inset-x-0 top-0 z-[1] flex h-5 items-center">
      <span className="truncate bg-panel pr-1.5">
        {row.label !== null && <span className="text-text">{row.label}</span>}
        {trackNotes(row.track).map((note, i) => (
          <span key={note.key} className="text-[0.6875rem] text-text-dim">
            {i > 0 || row.label !== null ? ` · ${note.text}` : note.text}
          </span>
        ))}
      </span>
    </span>
  );
}

function Mark({
  mark,
  color,
  axis,
  labelled,
  offset,
  plotPx,
  tipBind,
  tip,
}: {
  mark: PlacedSpan;
  color: ChartTone;
  axis: TimelineChartModel['axis'];
  labelled: boolean;
  offset: number;
  plotPx: number;
  tipBind: TipBind;
  tip: ReactNode;
}) {
  const top = `${(mark.row + offset) * ROW_REM}rem`;
  if (mark.startMs !== undefined) {
    const bar = ganttBar(mark.startMs, mark.atMs, axis);
    const named = barNameShows(mark.label, (bar.width / 100) * plotPx);
    return (
      <i
        {...tipBind}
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
        {named && <span className="block truncate">{mark.label}</span>}
        {tip}
      </i>
    );
  }
  const left = axisPercent(mark.atMs, axis);
  const before = left > LABEL_FLIP_PERCENT;
  return (
    <span
      {...tipBind}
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
      {tip}
    </span>
  );
}

const opensBar = (mark: PlacedSpan, marks: readonly PlacedSpan[]) =>
  marks.some((bar) => bar.row === mark.row && bar.startMs === mark.atMs);

const firstMomentPerRow = (marks: readonly PlacedSpan[]) =>
  new Set(
    marks
      .filter((mark) => mark.startMs === undefined && !opensBar(mark, marks))
      .filter((mark, i, moments) => moments.findIndex((m) => m.row === mark.row) === i)
      .map((mark) => mark.key)
  );

export function Timeline({ model }: { model: TimelineChartModel }) {
  const now = ganttNowPercent(model.axis);
  const at = (ms: number) => axisPercent(ms, model.axis);
  const rows = rowsOf(model);
  const [ref, widthPx] = useElementWidth();
  const [plotRef, plotPx] = useElementWidth<HTMLSpanElement>();
  const { t } = useTranslation();
  const { active, bind, close } = useMarkTip();
  const stacked = timelineStacks(widthPx);
  const grouped = model.lanes.some(
    (lane) =>
      (lane.tracks?.length ?? 0) > 0 ||
      lane.label.length > LONG_LANE_LABEL ||
      (lane.detail?.length ?? 0) > LONG_LANE_LABEL
  );
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-layout={stacked ? 'stacked' : 'side'}
      className={cx(
        'grid gap-x-2 text-xs',
        stacked ? 'grid-cols-1' : 'grid-cols-[minmax(0,5.5rem)_1fr]',
        grouped && !stacked && 'md:grid-cols-[minmax(0,8.5rem)_1fr]'
      )}
    >
      {!stacked && <span />}
      <span className="relative block h-4 text-[0.6875rem] text-text-dim">
        {labelledTicks(model.ticks, model.axis, plotPx)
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
      {!stacked && (
        <span className="grid content-start">
          {rows.map((row) => (
            <span
              key={row.track.key}
              className="grid content-start text-text-dim"
              style={{ height: rowHeight(row, false) }}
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
      )}
      <span ref={plotRef} className="relative grid content-start">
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
          const offset = headerRows(row, stacked);
          return (
            <span
              key={track.key}
              data-lane
              className="relative block overflow-hidden border-b border-line/50"
              style={{ height: rowHeight(row, stacked) }}
            >
              {offset > 0 && <LaneHeader row={row} />}
              {track.marks.map((mark) => {
                const id = `${track.key}:${mark.key}`;
                const color = mark.color ?? track.color;
                const place = {
                  lane: row.lane,
                  notes: track.detail === undefined ? [] : [track.detail],
                  swatch: toneColor(color),
                };
                return (
                  <Mark
                    key={mark.key}
                    mark={mark}
                    color={color}
                    axis={model.axis}
                    labelled={labelled.has(mark.key)}
                    offset={offset}
                    plotPx={plotPx}
                    tipBind={bind(id)}
                    tip={
                      active === id && (
                        <MarkTip
                          tip={timelineTip(mark, place, model.axis.now, t)}
                          onClose={close}
                        />
                      )
                    }
                  />
                );
              })}
            </span>
          );
        })}
        <i
          className="absolute -inset-y-1 block border-l-2 border-accent"
          style={{ left: `${now}%` }}
        />
      </span>
      {!stacked && <span />}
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
      {stacked && model.moreLanes && (
        <span className="truncate pt-1 text-[0.6875rem] text-text-dim">{model.moreLanes}</span>
      )}
    </div>
  );
}
