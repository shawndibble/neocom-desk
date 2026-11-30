import { securityBand } from '@/engine/securityStatus';
import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { scalePx } from '@/lib/fontScale';
import type { RouteChartModel, RouteLabels, RouteSystem } from './types';

const LABEL_GAP_PX = 6;
const WIDE_PITCH_PX = 8;
const MIN_PIP_PX = 2;
export const ANGLE_DEG = 50;
export const ANGLED_FOOTPRINT_PX = 20;
const ANGLED_GAP_PX = 2;
export const ANGLED_MAX_PX = 120;
export const ANGLED_TOP_PX = 6;
const XS_LINE_PX = 16;
const ANGLED_DROP_PX = 12;
const ANGLE_RAD = (ANGLE_DEG * Math.PI) / 180;
export const XS_OVER_LABEL = 12 / 11;

const xsLabelWidthPx = (name: string) => chartLabelWidthPx(name) * XS_OVER_LABEL;

export interface PipLayout {
  pitchPx: number;
  gapPx: number;
  continuous: boolean;
}

export interface PlacedLabel {
  index: number;
  leftPx: number;
  widthPx: number;
}

export interface RouteLabelLayout {
  orientation: 'across' | 'angled';
  labels: PlacedLabel[];
}

export function pipLayout(count: number, widthPx: number): PipLayout {
  if (count <= 0 || widthPx <= 0) return { pitchPx: 0, gapPx: 0, continuous: false };
  const pitchPx = widthPx / count;
  const gapPx = pitchPx >= WIDE_PITCH_PX ? 2 : 1;
  if (pitchPx - gapPx < MIN_PIP_PX) return { pitchPx, gapPx: 0, continuous: true };
  return { pitchPx, gapPx, continuous: false };
}

export const pipCenterPx = (index: number, layout: PipLayout): number =>
  index * layout.pitchPx + (layout.pitchPx - layout.gapPx) / 2;

export function killFractions(systems: readonly RouteSystem[]): number[] {
  const max = Math.max(0, ...systems.map((system) => system.kills ?? 0));
  return systems.map((system) => (max > 0 ? Math.max(0, system.kills ?? 0) / max : 0));
}

const isDanger = (system: RouteSystem): boolean =>
  system.flag !== undefined ||
  (system.security !== null && securityBand(system.security) !== 'highsec');

function labelOrder(systems: readonly RouteSystem[], mode: RouteLabels): number[] {
  const last = systems.length - 1;
  const ends = last > 0 ? [0, last] : [0];
  if (mode === 'ends') return ends;
  const middle = systems
    .map((system, index) => ({ system, index }))
    .filter(({ index }) => index > 0 && index < last)
    .filter(({ system }) => mode === 'all' || isDanger(system))
    .sort(
      (a, b) =>
        Number(b.system.flag !== undefined) - Number(a.system.flag !== undefined) ||
        (b.system.kills ?? 0) - (a.system.kills ?? 0) ||
        (a.system.security ?? 1) - (b.system.security ?? 1) ||
        a.index - b.index
    )
    .map(({ index }) => index);
  return [...ends, ...middle];
}

const clampLeft = (left: number, width: number, total: number) =>
  Math.min(Math.max(0, left), Math.max(0, total - width));

function placeGreedy(
  order: readonly number[],
  box: (index: number) => PlacedLabel,
  gapPx: number
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  for (const index of order) {
    const label = box(index);
    const clear = placed.every(
      (other) =>
        label.leftPx >= other.leftPx + other.widthPx + gapPx ||
        other.leftPx >= label.leftPx + label.widthPx + gapPx
    );
    if (clear) placed.push(label);
  }
  return placed.sort((a, b) => a.index - b.index);
}

function acrossBox(systems: readonly RouteSystem[], widthPx: number, layout: PipLayout) {
  const last = systems.length - 1;
  const endCap = last > 0 ? widthPx / 2 - scalePx(LABEL_GAP_PX) / 2 : widthPx;
  return (index: number): PlacedLabel => {
    const natural = xsLabelWidthPx(systems[index]?.name ?? '');
    if (index === 0) return { index, leftPx: 0, widthPx: Math.min(natural, endCap) };
    if (index === last) {
      const width = Math.min(natural, endCap);
      return { index, leftPx: widthPx - width, widthPx: width };
    }
    const width = Math.min(natural, widthPx);
    return {
      index,
      leftPx: clampLeft(pipCenterPx(index, layout) - width / 2, width, widthPx),
      widthPx: width,
    };
  };
}

function angledBox(widthPx: number, layout: PipLayout) {
  const footprint = scalePx(ANGLED_FOOTPRINT_PX);
  return (index: number): PlacedLabel => ({
    index,
    leftPx: clampLeft(pipCenterPx(index, layout) - footprint / 2, footprint, widthPx),
    widthPx: footprint,
  });
}

export function routeLabels(
  systems: readonly RouteSystem[],
  mode: RouteLabels,
  widthPx: number
): RouteLabelLayout {
  if (systems.length === 0 || widthPx <= 0) return { orientation: 'across', labels: [] };
  const layout = pipLayout(systems.length, widthPx);
  const order = labelOrder(systems, mode);
  const across = placeGreedy(order, acrossBox(systems, widthPx, layout), scalePx(LABEL_GAP_PX));
  if (mode !== 'all' || across.length === order.length) {
    return { orientation: 'across', labels: across };
  }
  return {
    orientation: 'angled',
    labels: placeGreedy(order, angledBox(widthPx, layout), scalePx(ANGLED_GAP_PX)),
  };
}

export interface RouteChartLayout extends RouteLabelLayout {
  widthPx: number;
  reservePx: number;
  heightPx: number;
}

function angledReachPx(systems: readonly RouteSystem[], labels: readonly PlacedLabel[]): number {
  const widest = Math.max(
    0,
    ...labels.map((label) => xsLabelWidthPx(systems[label.index]?.name ?? ''))
  );
  return Math.min(scalePx(ANGLED_MAX_PX), widest);
}

export function routeChartLayout(
  { systems, labels: mode }: Pick<RouteChartModel, 'systems' | 'labels'>,
  outerPx: number
): RouteChartLayout {
  const first = routeLabels(systems, mode, outerPx);
  const across = scalePx(XS_LINE_PX);
  if (first.orientation === 'across') {
    return { ...first, widthPx: outerPx, reservePx: 0, heightPx: across };
  }
  const reservePx = angledReachPx(systems, first.labels) * Math.cos(ANGLE_RAD);
  const widthPx = Math.max(1, outerPx - reservePx);
  const placed = routeLabels(systems, mode, widthPx);
  const heightPx =
    placed.orientation === 'angled'
      ? angledReachPx(systems, placed.labels) * Math.sin(ANGLE_RAD) +
        scalePx(ANGLED_TOP_PX + ANGLED_DROP_PX)
      : across;
  return { ...placed, widthPx, reservePx, heightPx };
}
