import { hbarPercent } from './geometry';
import { CHART_COLOR } from './palette';
import { RichRowFrame } from './RichRowFrame';
import { richColumns, useRichLayout } from './richRows';
import type { HBarsChartModel } from './types';

const LABEL = '6rem';
const LABEL_PX = 96;

export function HBars({ model, maxRows }: { model: HBarsChartModel; maxRows: number }) {
  const rows = model.rows.slice(0, maxRows);
  const [ref, layout] = useRichLayout(rows, LABEL_PX);
  const style = richColumns(LABEL, layout);
  return (
    <div ref={ref} aria-hidden={layout.linked ? undefined : true} className="grid gap-1.5">
      {rows.map((row) => (
        <RichRowFrame
          key={row.key}
          row={row}
          layout={layout}
          className="grid-cols-[minmax(0,6rem)_1fr_auto]"
          style={style}
          mark={
            <span className="block h-2 overflow-hidden rounded-[1px] bg-panel-2">
              <i
                className="block h-full"
                style={{
                  width: `${hbarPercent(row.share)}%`,
                  backgroundColor: CHART_COLOR[row.color ?? 'accent'],
                }}
              />
            </span>
          }
          text={<span className="text-end tabular-nums">{row.text}</span>}
        />
      ))}
    </div>
  );
}
