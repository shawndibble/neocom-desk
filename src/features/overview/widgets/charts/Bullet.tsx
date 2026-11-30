import { clamp } from '@/engine/math';
import { cx } from '@/lib/cx';
import { toneColor } from './palette';
import type { BulletChartModel, BulletRow } from './types';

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

export function Bullet({ model }: { model: BulletChartModel }) {
  const { rows } = model;
  if (rows.length === 1 && !model.more) {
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
  return (
    <div
      aria-hidden="true"
      data-layout="rows"
      className="grid grid-cols-[minmax(0,max-content)_minmax(40%,1fr)_auto] items-center gap-x-2 gap-y-2 text-xs"
    >
      {rows.map((row) => (
        <div key={row.key} data-row={row.key} className="contents">
          <span className="max-w-56 truncate text-text-dim">{row.label}</span>
          <BulletTrack row={row} />
          <span className="min-w-[2.5rem] text-end tabular-nums">{row.text}</span>
        </div>
      ))}
      {model.more && (
        <span data-part="more" className="col-span-3 truncate text-[0.6875rem] text-text-dim">
          {model.more}
        </span>
      )}
    </div>
  );
}
