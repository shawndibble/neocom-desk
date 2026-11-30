import type { ObservedMiningEntry, OreLine } from './types';
import type { DeadlineSeverity } from '@/engine/character/severity';
import { DAY_MS, HOUR_MS } from '@/lib/age';

export const DEFAULT_EXPIRY_HOURS = 48;
export const MAX_EXPIRY_HOURS = 96;
export const DEFAULT_CHUNK_M3_PER_HOUR = 30_000;
export const MOON_ORE_M3_PER_UNIT = 10;

export interface Extraction {
  id: string;
  structureId: number;
  moonId: number;
  startedAt: string;
  chunkArrivalAt: string;
  naturalDecayAt: string;
  laserFiredAt?: string;
  cancelledAt?: string;
}

export type ExtractionState = 'extracting' | 'ready' | 'fractured' | 'expired' | 'cancelled';

export interface ExtractionStatus {
  state: ExtractionState;
  fracturedAt?: string;
  fracturedBy?: 'laser' | 'auto';
  expiresAt?: string;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export interface BeltTimes {
  chunkArrivalMs: number;
  naturalDecayMs: number;
  laserFiredMs?: number;
  expiryHours?: number;
  fullyMinedMs?: number;
}

export interface BeltWindow {
  state: Exclude<ExtractionState, 'cancelled'>;
  arrivalMs: number;
  fracturedMs: number;
  expiresMs: number;
  fullyMined: boolean;
}

export function beltWindow(belt: BeltTimes, nowMs: number): BeltWindow {
  const fracturedMs = belt.laserFiredMs ?? belt.naturalDecayMs;
  const plannedMs =
    fracturedMs + Math.min(belt.expiryHours ?? DEFAULT_EXPIRY_HOURS, MAX_EXPIRY_HOURS) * HOUR_MS;
  const expiresMs =
    belt.fullyMinedMs === undefined
      ? plannedMs
      : Math.min(plannedMs, Math.max(fracturedMs, belt.fullyMinedMs));
  const state =
    nowMs < belt.chunkArrivalMs
      ? 'extracting'
      : nowMs < fracturedMs
        ? 'ready'
        : nowMs < expiresMs
          ? 'fractured'
          : 'expired';
  return {
    state,
    arrivalMs: belt.chunkArrivalMs,
    fracturedMs,
    expiresMs,
    fullyMined: expiresMs < plannedMs,
  };
}

export const beltMinable = ({ state }: BeltWindow): boolean =>
  state === 'ready' || state === 'fractured';

export function beltSeverity(window: BeltWindow, nowMs: number): DeadlineSeverity {
  if (window.state === 'ready') return 'warning';
  if (window.state === 'extracting' && window.arrivalMs - nowMs <= DAY_MS) return 'watch';
  return 'clear';
}

const finite = (ms: number) => (Number.isFinite(ms) ? ms : undefined);

interface ExtractionOpts {
  expiryHours?: number;
  fullyMinedAt?: string;
}

function extractionBelt(ex: Extraction, opts: ExtractionOpts = {}): BeltTimes {
  const laserFiredMs = ex.laserFiredAt === undefined ? undefined : Date.parse(ex.laserFiredAt);
  const fullyMinedMs = finite(opts.fullyMinedAt ? Date.parse(opts.fullyMinedAt) : NaN);
  return {
    chunkArrivalMs: Date.parse(ex.chunkArrivalAt),
    naturalDecayMs: Date.parse(ex.naturalDecayAt),
    ...(laserFiredMs === undefined ? {} : { laserFiredMs }),
    ...(opts.expiryHours === undefined ? {} : { expiryHours: opts.expiryHours }),
    ...(fullyMinedMs === undefined ? {} : { fullyMinedMs }),
  };
}

export const plannedBelt = (ex: Extraction, expiryHours: number | undefined): BeltWindow =>
  beltWindow(extractionBelt(ex, expiryHours === undefined ? {} : { expiryHours }), 0);

export function extractionStatus(
  ex: Extraction,
  now: string,
  opts: ExtractionOpts = {}
): ExtractionStatus {
  if (ex.cancelledAt) return { state: 'cancelled' };
  const window = beltWindow(extractionBelt(ex, opts), Date.parse(now));
  if (window.state === 'extracting' || window.state === 'ready') return { state: window.state };
  return {
    state: window.state,
    fracturedAt: iso(window.fracturedMs),
    fracturedBy: ex.laserFiredAt ? 'laser' : 'auto',
    expiresAt: iso(window.expiresMs),
  };
}

export interface ChunkSources {
  notified?: readonly { typeId: number; volumeM3: number }[];
  survey?: readonly { typeId: number; fraction: number }[];
  surveyVolumeM3?: number;
  surveyAt?: number;
  expiryHours?: number;
  chunkM3PerHour?: number;
  measured?: LearnedChunkRate;
}

export const MEASURED_RATE_WINDOW = 5;

export interface LearnedChunkRate {
  m3PerHour: number;
  cycles: number;
}

export interface ChunkRate {
  m3PerHour: number;
  basis: 'measured' | 'manual' | 'default';
  cycles?: number;
}

export function chunkRateFor(
  measured: LearnedChunkRate | undefined,
  manual: number | undefined
): ChunkRate {
  if (measured)
    return { m3PerHour: measured.m3PerHour, basis: 'measured', cycles: measured.cycles };
  if (manual !== undefined) return { m3PerHour: manual, basis: 'manual' };
  return { m3PerHour: DEFAULT_CHUNK_M3_PER_HOUR, basis: 'default' };
}

export interface MeasurableExtraction {
  structureId: number;
  startedAt: string;
  chunkArrivalAt: string;
  oreLines?: readonly { typeId: number; quantity: number }[];
}

export function measureChunkRate(ex: MeasurableExtraction): number | undefined {
  if (!ex.oreLines?.length) return undefined;
  const hours = (Date.parse(ex.chunkArrivalAt) - Date.parse(ex.startedAt)) / HOUR_MS;
  const units = ex.oreLines.reduce((sum, l) => sum + l.quantity, 0);
  if (!(hours > 0) || units <= 0) return undefined;
  return (units * MOON_ORE_M3_PER_UNIT) / hours;
}

export function learnChunkRates(
  extractions: readonly MeasurableExtraction[]
): Map<number, LearnedChunkRate> {
  const byStructure = new Map<number, { startedAt: string; rate: number }[]>();
  for (const ex of extractions) {
    const rate = measureChunkRate(ex);
    if (rate === undefined) continue;
    const list = byStructure.get(ex.structureId) ?? [];
    list.push({ startedAt: ex.startedAt, rate });
    byStructure.set(ex.structureId, list);
  }
  const learned = new Map<number, LearnedChunkRate>();
  for (const [structureId, list] of byStructure) {
    const recent = list
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, MEASURED_RATE_WINDOW)
      .map((c) => c.rate)
      .sort((a, b) => a - b);
    const mid = recent.length >> 1;
    const median = recent.length % 2 ? recent[mid] : (recent[mid - 1] + recent[mid]) / 2;
    learned.set(structureId, { m3PerHour: Math.round(median), cycles: recent.length });
  }
  return learned;
}

export interface SurveyScanSnapshot {
  at?: number;
  volumeM3: number;
  ores: { typeId: number; volumeM3: number }[];
}

export function surveySnapshotOf(
  rocks: readonly { ore: string; volume: number }[],
  typeIdOf: (ore: string) => number | undefined,
  at?: number
): SurveyScanSnapshot {
  const byType = new Map<number, number>();
  let volumeM3 = 0;
  for (const rock of rocks) {
    if (!(rock.volume > 0)) continue;
    volumeM3 += rock.volume;
    const typeId = typeIdOf(rock.ore);
    if (typeId !== undefined) byType.set(typeId, (byType.get(typeId) ?? 0) + rock.volume);
  }
  return {
    ...(at !== undefined ? { at } : {}),
    volumeM3,
    ores: [...byType]
      .map(([typeId, v]) => ({ typeId, volumeM3: v }))
      .sort((a, b) => a.typeId - b.typeId),
  };
}

function snapshotFractions(s: SurveyScanSnapshot): { typeId: number; fraction: number }[] {
  const total = s.ores.reduce((sum, o) => sum + o.volumeM3, 0);
  if (total === 0) return [];
  return s.ores.map((o) => ({ typeId: o.typeId, fraction: o.volumeM3 / total }));
}

export function surveyFractions(
  rocks: readonly { ore: string; volume: number }[],
  typeIdOf: (ore: string) => number | undefined
): { typeId: number; fraction: number }[] {
  return snapshotFractions(surveySnapshotOf(rocks, typeIdOf));
}

export function snapshotSources(
  s: SurveyScanSnapshot
): Pick<ChunkSources, 'survey' | 'surveyVolumeM3' | 'surveyAt'> {
  return {
    survey: snapshotFractions(s),
    surveyVolumeM3: s.volumeM3,
    ...(s.at !== undefined ? { surveyAt: s.at } : {}),
  };
}

export interface ChunkEstimate {
  source: 'notification' | 'survey' | 'unknown';
  oreLines: OreLine[];
  rate?: ChunkRate;
  measuredVolume?: boolean;
}

function scanInCycle(ex: Extraction, at: number | undefined, expiryHours: number | undefined) {
  if (at === undefined) return true;
  return at >= Date.parse(ex.chunkArrivalAt) && at <= plannedBelt(ex, expiryHours).expiresMs;
}

export function estimateChunk(ex: Extraction, sources: ChunkSources): ChunkEstimate {
  const units = (m3: number): number => Math.floor(m3 / MOON_ORE_M3_PER_UNIT);
  if (sources.notified?.length) {
    return {
      source: 'notification',
      oreLines: sources.notified.map((o) => ({ typeId: o.typeId, quantity: units(o.volumeM3) })),
    };
  }
  if (sources.survey?.length) {
    const volume = sources.surveyVolumeM3;
    const useMeasured =
      volume !== undefined && volume > 0 && scanInCycle(ex, sources.surveyAt, sources.expiryHours);
    const hours = (Date.parse(ex.chunkArrivalAt) - Date.parse(ex.startedAt)) / HOUR_MS;
    const rate = chunkRateFor(sources.measured, sources.chunkM3PerHour);
    const chunkM3 = useMeasured ? volume : hours * rate.m3PerHour;
    return {
      ...(useMeasured ? { measuredVolume: true } : { rate }),
      source: 'survey',
      oreLines: sources.survey.map((o) => ({
        typeId: o.typeId,
        quantity: units(chunkM3 * o.fraction),
      })),
    };
  }
  return { source: 'unknown', oreLines: [] };
}

export function minedDuringExtraction(
  ex: Extraction,
  entries: readonly ObservedMiningEntry[],
  opts: { expiryHours?: number } = {}
): OreLine[] {
  const { fracturedMs, expiresMs } = plannedBelt(ex, opts.expiryHours);
  const from = iso(fracturedMs).slice(0, 10);
  const through = iso(expiresMs).slice(0, 10);
  const mined = new Map<number, number>();
  for (const entry of entries) {
    if (entry.structureId !== ex.structureId || entry.date < from || entry.date > through) continue;
    for (const line of entry.oreLines) {
      mined.set(line.typeId, (mined.get(line.typeId) ?? 0) + line.quantity);
    }
  }
  return [...mined]
    .map(([typeId, quantity]) => ({ typeId, quantity }))
    .sort((a, b) => a.typeId - b.typeId);
}

export interface OreProgress {
  typeId: number;
  estimated: number;
  mined: number;
  left: number;
}

export function minedVsLeft(
  estimate: readonly OreLine[],
  mined: readonly OreLine[]
): OreProgress[] {
  return estimate.map((line) => {
    const got = mined.find((m) => m.typeId === line.typeId)?.quantity ?? 0;
    return {
      typeId: line.typeId,
      estimated: line.quantity,
      mined: got,
      left: Math.max(0, line.quantity - got),
    };
  });
}
