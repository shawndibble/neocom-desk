import type { WaterfallChartModel, WaterfallStep } from './types';

export const WATERFALL_MAX_STEPS = 8;
export const OTHER_STEP_KEY = 'other';
const MIN_BAR_PERCENT = 1.5;

export type WaterfallBarKind = 'total' | 'up' | 'down';

export interface WaterfallBar {
  key: string;
  label: string;
  text: string;
  kind: WaterfallBarKind;
  bottom: number;
  size: number;
  below: boolean;
}

export interface WaterfallGeometry {
  bars: WaterfallBar[];
  zero: number;
  connectors: number[];
}

export function foldSteps(
  steps: readonly WaterfallStep[],
  otherLabel: string,
  format: (delta: number) => string
): readonly WaterfallStep[] {
  if (steps.length <= WATERFALL_MAX_STEPS) return steps;
  const kept = new Set(
    steps
      .map((s, i) => ({ i, size: Math.abs(s.delta) }))
      .sort((a, b) => b.size - a.size || a.i - b.i)
      .slice(0, WATERFALL_MAX_STEPS - 1)
      .map((s) => s.i)
  );
  const rest = steps.filter((_, i) => !kept.has(i)).reduce((sum, s) => sum + s.delta, 0);
  return [
    ...steps.filter((_, i) => kept.has(i)),
    { key: OTHER_STEP_KEY, label: otherLabel, delta: rest, text: format(rest) },
  ];
}

interface Span {
  key: string;
  label: string;
  text: string;
  kind: WaterfallBarKind;
  from: number;
  to: number;
}

function spansOf(model: WaterfallChartModel, steps: readonly WaterfallStep[]) {
  let running = model.start?.value ?? 0;
  const spans: Span[] = model.start
    ? [
        {
          key: 'start',
          label: model.start.label,
          text: model.start.text,
          kind: 'total',
          from: 0,
          to: running,
        },
      ]
    : [];
  const levels = model.start ? [running] : [];
  for (const step of steps) {
    const from = running;
    running += step.delta;
    spans.push({
      key: step.key,
      label: step.label,
      text: step.text,
      kind: step.delta < 0 ? 'down' : 'up',
      from,
      to: running,
    });
    levels.push(running);
  }
  spans.push({
    key: 'end',
    label: model.end.label,
    text: model.end.text,
    kind: 'total',
    from: 0,
    to: model.end.value,
  });
  return { spans, levels };
}

export function waterfallGeometry(
  model: WaterfallChartModel,
  steps: readonly WaterfallStep[] = model.steps
): WaterfallGeometry {
  const { spans, levels } = spansOf(model, steps);
  const values = spans.flatMap((s) => [s.from, s.to]);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const range = hi - lo;
  const pct = (v: number) => (range > 0 ? ((v - lo) / range) * 100 : 0);
  const bars = spans.map((s): WaterfallBar => {
    const top = pct(Math.max(s.from, s.to));
    const bottom = pct(Math.min(s.from, s.to));
    const below = s.to < s.from;
    const base = { key: s.key, label: s.label, text: s.text, kind: s.kind, below };
    if (range <= 0) return { ...base, bottom: 0, size: 0 };
    const size = Math.max(MIN_BAR_PERCENT, top - bottom);
    return { ...base, bottom: Math.min(bottom, 100 - size), size };
  });
  return { bars, zero: pct(0), connectors: levels.map(pct) };
}
