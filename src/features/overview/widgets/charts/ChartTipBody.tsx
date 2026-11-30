import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ChartTooltipShell } from '@/components/ui/ChartTooltipShell';
import { cx } from '@/lib/cx';
import { useTimeZone } from '@/lib/timeFormat';
import { whenRows } from './tipContent';
import type { ChartTip, ChartTipRow } from './types';

const TONE_CLASS = { good: 'text-isk-pos', bad: 'text-isk-neg', plain: 'text-text' } as const;

function Value({ row }: { row: ChartTipRow }) {
  return (
    <>
      <span className={cx('block', TONE_CLASS[row.tone ?? 'plain'])}>{row.value}</span>
      {row.sub && <span className="block text-text-dim">{row.sub}</span>}
    </>
  );
}

export function ChartTipBody({ tip }: { tip: ChartTip }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const rows = [...(tip.when ? whenRows(tip.when, timeZone, t) : []), ...tip.rows];
  return (
    <div data-chart-tip className="grid max-w-72 gap-1.5 leading-tight">
      <div className="grid gap-0.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-text">
          {tip.swatch && (
            <i
              aria-hidden="true"
              data-part="swatch"
              className="block size-2 shrink-0 rounded-[1px]"
              style={{ backgroundColor: tip.swatch }}
            />
          )}
          <span className="min-w-0">{tip.title}</span>
        </span>
        {tip.caption && <span data-part="caption">{tip.caption}</span>}
      </div>
      {rows.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-line pt-1.5">
          {rows.map((row, i) =>
            row.label === undefined ? (
              <dd key={i} className="col-span-2 text-end">
                <Value row={row} />
              </dd>
            ) : (
              <Fragment key={i}>
                <dt>{row.label}</dt>
                <dd className="text-end">
                  <Value row={row} />
                </dd>
              </Fragment>
            )
          )}
        </dl>
      )}
      {tip.footer && <p className="border-t border-line pt-1.5">{tip.footer}</p>}
    </div>
  );
}

export function ChartTipCard({ tip }: { tip: ChartTip }) {
  return (
    <ChartTooltipShell hidden>
      <ChartTipBody tip={tip} />
    </ChartTooltipShell>
  );
}
