import { clamp } from '@/engine/math';
import { cx } from '@/lib/cx';
import { toneColor } from './palette';
import { scalePx } from '@/lib/fontScale';
import { RichRowFrame } from './RichRowFrame';
import { richRowTip } from './tipContent';
import { labelWidthPx, richColumns, useRichLayout } from './richRows';
import type { BulletChartModel, BulletRow } from './types';

const LABEL_CAP_REM = 14;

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
  const labelPx = labelWidthPx(rows, scalePx(LABEL_CAP_REM * 16));
  const [ref, layout] = useRichLayout(rows, labelPx, 0.4);
  const style = richColumns(`${labelPx}px`, layout, 'minmax(40%,1fr)');
  return (
    <div
      ref={ref}
      aria-hidden={layout.linked ? undefined : true}
      data-layout="rows"
      className="grid gap-y-2"
    >
      {rows.map((row) => (
        <RichRowFrame
          key={row.key}
          row={row}
          layout={layout}
          style={style}
          mark={<BulletTrack row={row} />}
          text={<span className="text-end tabular-nums">{row.text}</span>}
          tip={richRowTip(row, toneColor(row.color))}
        />
      ))}
      {model.more && (
        <span
          aria-hidden="true"
          data-part="more"
          className="truncate text-[0.6875rem] text-text-dim"
        >
          {model.more}
        </span>
      )}
    </div>
  );
}

export function Bullet({ model }: { model: BulletChartModel }) {
  const { rows } = model;
  if (rows.length === 1 && !model.more && !rows[0]!.cells?.length && !rows[0]!.to) {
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
