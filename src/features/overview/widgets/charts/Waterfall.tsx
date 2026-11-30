import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIskCompactSigned } from '@/lib/isk';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import { CHART_COLOR } from './palette';
import type { WaterfallChartModel } from './types';
import {
  foldSteps,
  WATERFALL_MAX_STEPS,
  waterfallGeometry,
  type WaterfallBar,
  type WaterfallBarKind,
} from './waterfallGeometry';

const TEXT_CHAR_PX = 6;
const TEXT_GAP_PX = 4;

const FILL: Record<WaterfallBarKind, string> = {
  total: CHART_COLOR.neutral,
  up: CHART_COLOR.iskPos,
  down: CHART_COLOR.iskNeg,
};

const fits = (text: string, slotPx: number) =>
  slotPx <= 0 || text.length * TEXT_CHAR_PX + TEXT_GAP_PX <= slotPx;

const longestWord = (label: string) =>
  label.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useObservedMeasure(
    () => (ref.current ? [ref.current] : null),
    () => setWidth(ref.current?.clientWidth ?? 0),
    []
  );
  return { ref, width };
}

function Value({ bar }: { bar: WaterfallBar }) {
  return (
    <b
      data-part="value"
      className="pointer-events-none absolute inset-x-0 text-center text-[0.6875rem] leading-none font-normal whitespace-nowrap text-text tabular-nums"
      style={
        bar.below
          ? { top: `calc(${100 - bar.bottom}% + 2px)` }
          : { bottom: `calc(${bar.bottom + bar.size}% + 2px)` }
      }
    >
      {bar.text}
    </b>
  );
}

export function Waterfall({ model, height }: { model: WaterfallChartModel; height: number }) {
  const { t } = useTranslation();
  const { ref, width } = useWidth();
  const steps = foldSteps(
    model.steps,
    t('overview.widgets.chart.otherSteps', {
      count: model.steps.length - (WATERFALL_MAX_STEPS - 1),
    }),
    formatIskCompactSigned
  );
  const { bars, zero, connectors } = waterfallGeometry(model, steps);
  const count = bars.length;
  const slot = width / count;
  const centre = (i: number) => `${((i + 0.5) / count) * 100}%`;
  const everyValueFits = bars.every((bar) => fits(bar.text, slot));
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
            className={fits(longestWord(bar.label), slot) ? 'line-clamp-2' : 'truncate'}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}
