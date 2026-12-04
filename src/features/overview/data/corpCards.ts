import { worstSeverity, type DeadlineSeverity } from '@/engine/character/severity';
import { HOUR_MS } from '@/lib/age';
import {
  buildCorpBoard,
  type BoardExtractionSource,
  type BoardStarbaseSource,
  type CorpBoardItem,
} from '@/engine/corp/board';
import { beltMinable, beltWindow } from '@/engine/corpTaxBook/extraction';
import type { StructuresBoardData, StructuresView } from './boardData';

export const CORP_CACHE_WINDOW_MS = HOUR_MS;

export function structuresView(
  data: StructuresBoardData,
  nowMs: number,
  starbases?: readonly BoardStarbaseSource[]
): StructuresView {
  const { structures, ...rest } = data;
  const towers = starbases?.length ?? 0;
  return {
    ...rest,
    structureCount: rest.structureCount + towers,
    items:
      structures === null && towers === 0
        ? null
        : buildCorpBoard({
            nowMs,
            staleWindowMs: CORP_CACHE_WINDOW_MS,
            structures: structures ?? undefined,
            starbases,
          }),
  };
}

export interface StructureCounts {
  timers: number;
  lowFuel: number;
  offline: number;
}

export function structureCounts(items: readonly CorpBoardItem[]): StructureCounts {
  let timers = 0;
  const lowFuel = new Set<string>();
  let offline = 0;
  for (const item of items) {
    if (item.kind === 'structureTimer') timers += 1;
    else if (item.kind === 'structureFuel') {
      if (item.severity === 'critical' || item.severity === 'warning')
        lowFuel.add(item.id.replace(/^(fuel|gas):/, ''));
    } else if (item.kind === 'serviceOffline') offline += 1;
  }
  return { timers, lowFuel: lowFuel.size, offline };
}

export function structuresSeverity(data: StructuresView | null): DeadlineSeverity | null {
  if (data === null || data.items === null) return null;
  return worstSeverity(data.items.map((item) => item.severity));
}

export function structuresDeadline(
  items: readonly CorpBoardItem[],
  nowMs: number
): {
  atMs: number;
  kind: 'structureTimer' | 'structureFuel';
  subject: string;
  severity: DeadlineSeverity;
} | null {
  let soonest: CorpBoardItem | null = null;
  for (const item of items) {
    if (item.kind !== 'structureTimer' && item.kind !== 'structureFuel') continue;
    if (item.timing !== 'timed' || item.deadlineMs === null) continue;
    if (item.withinStaleWindow || item.deadlineMs <= nowMs) continue;
    if (soonest === null || item.deadlineMs < (soonest.deadlineMs ?? Infinity)) soonest = item;
  }
  if (soonest === null || soonest.deadlineMs === null) return null;
  return {
    atMs: soonest.deadlineMs,
    kind: soonest.kind === 'structureTimer' ? 'structureTimer' : 'structureFuel',
    subject: soonest.subject,
    severity: soonest.severity,
  };
}

export interface MoonBelts {
  minable: number;
  next: BoardExtractionSource | null;
  extracting: number;
}

export function moonBelts(sources: readonly BoardExtractionSource[], nowMs: number): MoonBelts {
  let minable = 0;
  const extracting: BoardExtractionSource[] = [];
  for (const source of sources) {
    const belt = beltWindow(source, nowMs);
    if (beltMinable(belt)) minable += 1;
    else if (belt.state === 'extracting') extracting.push(source);
  }
  const next = extracting.reduce<BoardExtractionSource | null>(
    (soonest, source) =>
      soonest === null || source.chunkArrivalMs < soonest.chunkArrivalMs ? source : soonest,
    null
  );
  return { minable, next, extracting: extracting.length };
}
