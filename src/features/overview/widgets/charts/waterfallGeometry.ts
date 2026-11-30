import type { WaterfallChartModel, WaterfallTotal } from './types';

const MIN_BAR_PERCENT = 1.5;
const BASELINE_HEADROOM = 0.5;
const NICE_STEPS = [1, 2, 5, 10] as const;

export type WaterfallBarKind = 'total' | 'up' | 'down';

export interface WaterfallBar {
  key: string;
  label: string;
  text: string;
  kind: WaterfallBarKind;
  bottom: number;
  size: number;
  below: boolean;
  cut: boolean;
}

export interface WaterfallGeometry {
  bars: WaterfallBar[];
  axis: number;
  connectors: number[];
  baseline: string | null;
}

interface Span {
  key: string;
  label: string;
  text: string;
  kind: WaterfallBarKind;
  from: number;
  to: number;
}

type Totals = Pick<WaterfallChartModel, 'start' | 'steps' | 'end'>;

function levelsOf(model: Totals) {
  let running = model.start?.value ?? 0;
  const levels = model.start ? [running] : [];
  for (const step of model.steps) {
    running += step.delta;
    levels.push(running);
  }
  return levels;
}

function niceStep(value: number) {
  const power = 10 ** Math.floor(Math.log10(value));
  return power * NICE_STEPS.find((n) => n * power >= value)!;
}

export function waterfallBaseline(model: Totals): number | null {
  if (!model.start) return null;
  const totals = [...levelsOf(model), model.end.value];
  const low = Math.min(...totals);
  const span = Math.max(...totals) - low;
  if (low <= 0 || span <= 0) return null;
  const headroom = span * BASELINE_HEADROOM;
  const step = niceStep(headroom / 2);
  const baseline = Math.floor((low - headroom) / step) * step;
  return baseline > 0 ? baseline : null;
}

function spansOf(model: WaterfallChartModel, base: number): Span[] {
  const total = (key: string, t: WaterfallTotal): Span => ({
    key,
    label: t.label,
    text: t.text,
    kind: 'total',
    from: base,
    to: t.value,
  });
  let running = model.start?.value ?? 0;
  const steps = model.steps.map((step): Span => {
    const from = running;
    running += step.delta;
    return {
      key: step.key,
      label: step.label,
      text: step.text,
      kind: step.delta < 0 ? 'down' : 'up',
      from,
      to: running,
    };
  });
  return [...(model.start ? [total('start', model.start)] : []), ...steps, total('end', model.end)];
}

function usableBaseline(model: WaterfallChartModel) {
  const { baseline } = model;
  if (!model.start || !baseline || baseline.value <= 0) return null;
  const lowest = Math.min(...levelsOf(model), model.end.value);
  return baseline.value < lowest ? baseline : null;
}

export function waterfallGeometry(model: WaterfallChartModel): WaterfallGeometry {
  const baseline = usableBaseline(model);
  const base = baseline?.value ?? 0;
  const spans = spansOf(model, base);
  const values = spans.flatMap((s) => [s.from, s.to]);
  const lo = Math.min(base, ...values);
  const hi = Math.max(base, ...values);
  const range = hi - lo;
  const pct = (v: number) => (range > 0 ? ((v - lo) / range) * 100 : 0);
  const bars = spans.map((s): WaterfallBar => {
    const top = pct(Math.max(s.from, s.to));
    const bottom = pct(Math.min(s.from, s.to));
    const below = s.to < s.from;
    const cut = baseline !== null && s.kind === 'total';
    const shown = { key: s.key, label: s.label, text: s.text, kind: s.kind, below, cut };
    if (range <= 0) return { ...shown, bottom: 0, size: 0 };
    const size = Math.max(MIN_BAR_PERCENT, top - bottom);
    return { ...shown, bottom: Math.min(bottom, 100 - size), size };
  });
  return {
    bars,
    axis: pct(base),
    connectors: levelsOf(model).map(pct),
    baseline: baseline?.text ?? null,
  };
}
