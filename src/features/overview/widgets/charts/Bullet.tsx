import { clamp } from '@/engine/math';
import { cx } from '@/lib/cx';
import { toneColor } from './palette';
import { labelWidthPx, richColumns, useRichLayout } from './richRows';
import type { BulletChartModel, BulletRow } from './types';

const LABEL_CAP_PX = 224;

const bulletPercent = (value: number, max: number): number =>
  max > 0 ? (clamp(value, 0, max) / max) * 100 : 0;

export function BulletTrack({ row, tall }: { row: BulletRow; tall?: boolean }) {
  return (
    <span className={cx('relative block rounded-[2px] bg-line/60', tall ? 'h-3' : 'h-2.5')}>
      <i
        data-part="bar"
        className="absolute inset-y-1/4 left-0 block rounded-[1px]"
        style={{
          width: `${bulletPercent(row.value, row.max)}%`,
          backgroundColor: toneColor(row.color),
        }}
      />
      {row.target !== undefined && (
        <i
          data-part="target"
          className="absolute -inset-y-0.5 block w-0.5 -translate-x-1/2 bg-text"
          style={{ left: `${bulletPercent(row.target, row.max)}%` }}
        />
      )}
    </span>
  );
}

function BulletRows({ model }: { model: BulletChartModel }) {
  const { rows } = model;
  const [ref, layout] = useRichLayout(rows, labelWidthPx(rows, LABEL_CAP_PX), 0.4);
  const style = richColumns('max-content', layout, 'minmax(40%,1fr)');
  const span = 3 + layout.cells.length;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-layout="rows"
      className={cx(
        'grid items-center gap-x-2 gap-y-2 text-xs',
        style === undefined && 'grid-cols-[minmax(0,max-content)_minmax(40%,1fr)_auto]'
      )}
      style={style}
    >
      {rows.map((row) => (
        <div key={row.key} data-row={row.key} className="contents">
          <span className="max-w-56 truncate text-text-dim">{row.label}</span>
          <BulletTrack row={row} />
          <span className="min-w-[2.5rem] text-end tabular-nums">{row.text}</span>
          {layout.cells.map((_, i) => (
            <span key={i} data-cell className="truncate text-end tabular-nums text-text-dim">
              {row.cells?.[i] ?? ''}
            </span>
          ))}
        </div>
      ))}
      {model.more && (
        <span
          data-part="more"
          className="truncate text-[0.6875rem] text-text-dim"
          style={{ gridColumn: `span ${span} / span ${span}` }}
        >
          {model.more}
        </span>
      )}
    </div>
  );
}

export function Bullet({ model }: { model: BulletChartModel }) {
  const { rows } = model;
  if (rows.length === 1 && !model.more && !rows[0]!.cells?.length) {
    const [row] = rows;
    return (
      <div aria-hidden="true" data-layout="single" className="grid gap-1.5 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-text-dim">{row.label}</span>
          <span className="shrink-0 tabular-nums">{row.text}</span>
        </div>
        <BulletTrack row={row} tall />
      </div>
    );
  }
  return <BulletRows model={model} />;
}
