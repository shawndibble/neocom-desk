import { useTranslation } from 'react-i18next';
import { chartLabelFits } from '@/lib/chartLabelFit';
import { useElementWidth } from '@/lib/useElementWidth';
import { ChartHover } from './ChartHover';
import { CHART_COLOR } from './palette';
import { waterfallTips } from './tipContent';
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

const BAR_CLASS = 'absolute inset-x-[18%] mx-auto block max-w-12 rounded-[1px]';
const BREAK_STUB = '0.375rem';
const BREAK_LIFT = '0.4375rem';
const STUB_EDGE = 'polygon(0 100%, 0 50%, 25% 0, 50% 50%, 75% 0, 100% 50%, 100% 100%)';
const BAR_EDGE =
  'polygon(0 0, 100% 0, 100% 100%, 75% calc(100% - 0.1875rem), 50% 100%, 25% calc(100% - 0.1875rem), 0 100%)';

function Column({ bar }: { bar: WaterfallBar }) {
  const fill = {
    backgroundColor: FILL[bar.kind],
    opacity: bar.kind === 'total' ? 0.6 : 1,
  };
  if (!bar.cut) {
    return (
      <i
        className={BAR_CLASS}
        style={{ ...fill, bottom: `${bar.bottom}%`, height: `${bar.size}%` }}
      />
    );
  }
  return (
    <>
      <i
        data-part="break"
        className={BAR_CLASS}
        style={{ ...fill, bottom: `${bar.bottom}%`, height: BREAK_STUB, clipPath: STUB_EDGE }}
      />
      <i
        className={BAR_CLASS}
        style={{
          ...fill,
          bottom: `calc(${bar.bottom}% + ${BREAK_LIFT})`,
          height: `calc(${bar.size}% - ${BREAK_LIFT})`,
          clipPath: BAR_EDGE,
        }}
      />
    </>
  );
}

export function Waterfall({ model, height }: { model: WaterfallChartModel; height: number }) {
  const [ref, width] = useElementWidth();
  const { bars, axis, connectors, baseline } = waterfallGeometry(model);
  const count = bars.length;
  const { t } = useTranslation();
  const tips = waterfallTips(model, t);
  const slot = width / count;
  const centre = (i: number) => `${((i + 0.5) / count) * 100}%`;
  const everyValueFits = bars.every((bar) => chartLabelFits(bar.text, slot));
  const showValue = (bar: WaterfallBar) =>
    bar.text !== '' && (everyValueFits || bar.kind === 'total');
  return (
    <div aria-hidden="true" ref={ref} className="grid gap-1">
      <ChartHover
        tips={tips.length === count ? tips : undefined}
        layout="columns"
        className="my-3.5 w-full"
        style={{ height }}
      >
        <i
          className="pointer-events-none absolute inset-x-0 block border-t border-line-bright"
          style={{ bottom: `${axis}%` }}
        />
        {baseline !== null && (
          <b
            data-part="baseline"
            className="pointer-events-none absolute top-full left-0 mt-0.5 text-[0.6875rem] leading-none font-normal whitespace-nowrap text-text-dim tabular-nums"
          >
            {baseline}
          </b>
        )}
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
            <Column bar={bar} />
            {showValue(bar) && <Value bar={bar} />}
          </span>
        ))}
      </ChartHover>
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
