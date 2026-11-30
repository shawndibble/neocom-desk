import { areaPoints } from './geometry';
import { CHART_COLOR } from './palette';
import { RichRowFrame } from './RichRowFrame';
import { richColumns, useRichLayout } from './richRows';
import type { SparkChartModel } from './types';

const SPARK_HEIGHT = 22;
const LABEL = '4.875rem';
const LABEL_PX = 78;

export function Sparklines({ model, maxRows }: { model: SparkChartModel; maxRows: number }) {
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
          className="grid-cols-[minmax(0,4.875rem)_1fr_auto]"
          style={style}
          mark={
            <svg
              viewBox={`0 0 100 ${SPARK_HEIGHT}`}
              preserveAspectRatio="none"
              className="block w-full"
              style={{ height: SPARK_HEIGHT, color: CHART_COLOR[row.color ?? 'accent'] }}
            >
              <polyline
                points={areaPoints(row.values, SPARK_HEIGHT).line.join(' ')}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          }
          text={<b className="text-end font-semibold tabular-nums">{row.text}</b>}
        />
      ))}
    </div>
  );
}
