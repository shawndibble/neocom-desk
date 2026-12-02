import type { RouteStep } from '@/engine/route/routeSafetyTrip';

export type SegmentKind = 'gate' | 'hole' | 'bridge' | 'jump';

export interface TripRow {
  systemId: number;
  entry: Pick<RouteStep, 'kind'> | null;
}

export interface TripSegment {
  kind: SegmentKind;
  ids: number[];
}

export interface StopDisc {
  systemId: number;
  label: string;
}

export function tripSegments(
  legs: readonly (readonly TripRow[])[],
  onMap: (systemId: number) => boolean
): TripSegment[] {
  const out: TripSegment[] = [];
  for (const rows of legs) {
    let prev: number | null = null;
    let skipped = false;
    let legStart = out.length;
    for (const { systemId, entry } of rows) {
      if (!onMap(systemId)) {
        skipped = prev !== null;
        continue;
      }
      if (skipped && entry?.kind !== 'hole') {
        prev = null;
        legStart = out.length;
      }
      if (prev !== null && prev !== systemId) {
        const kind: SegmentKind = entry?.kind ?? 'gate';
        const last = out.length > legStart ? out[out.length - 1] : null;
        if (last?.kind === kind) last.ids.push(systemId);
        else out.push({ kind, ids: [prev, systemId] });
      }
      prev = systemId;
      skipped = false;
    }
  }
  return out;
}

export function stopDiscs(
  fromId: number | null,
  stops: readonly number[],
  legs: readonly { from: number; to: number }[] | null,
  startLabel: string
): StopDisc[] {
  const order = legs ? legs.map((leg) => leg.to) : stops;
  const discs: StopDisc[] = fromId === null ? [] : [{ systemId: fromId, label: startLabel }];
  for (const systemId of order) {
    if (discs.some((d) => d.systemId === systemId)) continue;
    discs.push({ systemId, label: String(discs.length + (fromId === null ? 1 : 0)) });
  }
  return discs;
}
