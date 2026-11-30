import type { WaterfallChartModel } from './types';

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

interface Span {
  key: string;
  label: string;
  text: string;
  kind: WaterfallBarKind;
  from: number;
  to: number;
}

function spansOf(model: WaterfallChartModel) {
  let running = 0;
  const spans: Span[] = [];
  const levels: number[] = [];
  for (const step of model.steps) {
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

export function waterfallGeometry(model: WaterfallChartModel): WaterfallGeometry {
  const { spans, levels } = spansOf(model);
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
