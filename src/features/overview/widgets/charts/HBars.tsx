import { useTranslation } from 'react-i18next';
import { hbarPercent } from './geometry';
import { CHART_COLOR } from './palette';
import { scalePx } from '@/lib/fontScale';
import { RichRowFrame } from './RichRowFrame';
import { richRowTip } from './tipContent';
import { richColumns, useRichLayout } from './richRows';
import type { HBarsChartModel } from './types';

const LABEL_REM = 6;

export function HBars({ model, maxRows }: { model: HBarsChartModel; maxRows: number }) {
  const { t } = useTranslation();
  const rows = model.rows.slice(0, maxRows);
  const more = model.rows.length - rows.length;
  const [ref, layout] = useRichLayout(rows, scalePx(LABEL_REM * 16));
  const style = richColumns(`${LABEL_REM}rem`, layout);
  return (
    <div ref={ref} aria-hidden={layout.linked ? undefined : true} className="grid gap-1.5">
      {rows.map((row) => (
        <RichRowFrame
          key={row.key}
          row={row}
          layout={layout}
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
          tip={richRowTip(row, CHART_COLOR[row.color ?? 'accent'])}
        />
      ))}
      {more > 0 && (
        <span aria-hidden="true" className="truncate text-[0.6875rem] text-text-dim">
          {t('overview.widgets.moreRows', { count: more })}
        </span>
      )}
    </div>
  );
}
