import { chartLabelFits } from '@/lib/chartLabelFit';
import { useElementWidth } from '@/lib/useElementWidth';
import { CHART_COLOR } from './palette';
import type { WaterfallChartModel } from './types';
import { waterfallGeometry, type WaterfallBar, type WaterfallBarKind } from './waterfallGeometry';

const FILL: Record<WaterfallBarKind, string> = {
  total: CHART_COLOR.neutral,
  up: CHART_COLOR.iskPos,
  down: CHART_COLOR.iskNeg,
};

const longestWord = (label: string) =>
  label.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');

function Value({ bar }: { bar: WaterfallBar }) {
  return (
    <b
      data-part="value"
      className="pointer-events-none absolute inset-x-0 text-center text-[0.6875rem] leading-none font-normal whitespace-nowrap text-text tabular-nums"
      style={
        bar.below
          ? { top: `calc(${100 - bar.bottom}% + 0.125rem)` }
          : { bottom: `calc(${bar.bottom + bar.size}% + 0.125rem)` }
      }
    >
      {bar.text}
    </b>
  );
}

export function Waterfall({ model, height }: { model: WaterfallChartModel; height: number }) {
  const [ref, width] = useElementWidth();
  const { bars, zero, connectors } = waterfallGeometry(model);
  const count = bars.length;
  const slot = width / count;
  const centre = (i: number) => `${((i + 0.5) / count) * 100}%`;
  const everyValueFits = bars.every((bar) => chartLabelFits(bar.text, slot));
  const showValue = (bar: WaterfallBar) =>
    bar.text !== '' && (everyValueFits || bar.kind === 'total');
  return (
    <div aria-hidden="true" ref={ref} className="grid gap-1">
      <div className="relative my-3.5 w-full" style={{ height }}>
        <i
          className="pointer-events-none absolute inset-x-0 block border-t border-line-bright"
          style={{ bottom: `${zero}%` }}
        />
        {connectors.map((level, i) => (
          <i
            key={`link-${bars[i]!.key}`}
            data-part="connector"
            className="pointer-events-none absolute block border-t border-text-dim/50"
            style={{
              left: centre(i),
              width: `${100 / count}%`,
              bottom: `${level}%`,
            }}
          />
        ))}
        {bars.map((bar, i) => (
          <span
            key={bar.key}
            data-bar={bar.key}
            data-kind={bar.kind}
            className="absolute inset-y-0 block"
            style={{ left: `${(i / count) * 100}%`, width: `${100 / count}%` }}
          >
            <i
              className="absolute inset-x-[18%] mx-auto block max-w-12 rounded-[1px]"
              style={{
                bottom: `${bar.bottom}%`,
                height: `${bar.size}%`,
                backgroundColor: FILL[bar.kind],
                opacity: bar.kind === 'total' ? 0.6 : 1,
              }}
            />
            {showValue(bar) && <Value bar={bar} />}
          </span>
        ))}
      </div>
      <div
        className="grid gap-0.5 text-center text-[0.6875rem] leading-tight text-text-dim"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        {bars.map((bar) => (
          <span
            key={bar.key}
            data-label={bar.key}
            className={chartLabelFits(longestWord(bar.label), slot) ? 'line-clamp-2' : 'truncate'}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}
