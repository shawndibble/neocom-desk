import type { BoardExtractionSource } from '../corp/board';
import {
  officerLabelsOf,
  refineryLabeler,
  structureNamesOf,
  type StoredRefineryLabel,
  type StoredRefineryStructure,
} from './refinery';
import { extractionStatus } from './extraction';
import { extractionId, toEngineExtraction, type SyncExtraction } from './sync';

export interface FeederChunkBook {
  extractions: readonly SyncExtraction[];
  structureExpiryHours?: Readonly<Record<string, number>>;
  feeders: readonly {
    refineryLabels?: Readonly<Record<string, StoredRefineryLabel>>;
    refineryStructures?: Readonly<Record<string, StoredRefineryStructure>>;
  }[];
}

export interface FeederChunksInput {
  books: readonly FeederChunkBook[];
  skip: ReadonlySet<number>;
  now: number;
}

function bookLabeler(book: FeederChunkBook): (structureId: number) => string {
  const labels = officerLabelsOf(book.feeders);
  const names = structureNamesOf(book.feeders);
  const moons = new Map(book.extractions.map((x) => [x.structureId, x.moonId]));
  return refineryLabeler({
    officerLabels: (id) => labels.get(id),
    structureName: (id) => names.get(id),
    fallback: (id) => `Moon ${moons.get(id) ?? id}`,
  });
}

type ExpiryHours = FeederChunkBook['structureExpiryHours'];

function beltFacts(x: SyncExtraction, expiryHours: ExpiryHours) {
  const hours = expiryHours?.[String(x.structureId)];
  const laserMs = x.laserFiredAt ? Date.parse(x.laserFiredAt) : NaN;
  const minedMs = x.fullyMined ? Date.parse(x.fullyMined.at) : NaN;
  return {
    ...(Number.isFinite(laserMs) ? { laserFiredMs: laserMs } : {}),
    ...(hours === undefined ? {} : { expiryHours: hours }),
    ...(Number.isFinite(minedMs) ? { fullyMinedMs: minedMs } : {}),
  };
}

function bookBelt(
  x: SyncExtraction,
  expiryHours: ExpiryHours,
  subject: string,
  now: number
): BoardExtractionSource | null {
  const chunkArrivalMs = Date.parse(x.chunkArrivalTime);
  const naturalDecayMs = Date.parse(x.naturalDecayTime);
  if (!Number.isFinite(chunkArrivalMs) || !Number.isFinite(naturalDecayMs)) return null;
  const facts = beltFacts(x, expiryHours);
  const status = extractionStatus(toEngineExtraction(x), new Date(now).toISOString(), {
    ...(facts.expiryHours === undefined ? {} : { expiryHours: facts.expiryHours }),
    ...(x.fullyMined ? { fullyMinedAt: x.fullyMined.at } : {}),
  });
  if (status.state === 'expired') return null;
  const startMs = Date.parse(x.extractionStartTime);
  return {
    structureId: x.structureId,
    subject,
    chunkArrivalMs,
    naturalDecayMs,
    ...(Number.isFinite(startMs) ? { extractionStartMs: startMs } : {}),
    ...facts,
  };
}

export function feederChunksByCorporation(
  input: FeederChunksInput
): Map<number, BoardExtractionSource[]> {
  const out = new Map<number, BoardExtractionSource[]>();
  const seen = new Set<string>();
  for (const book of input.books) {
    const label = bookLabeler(book);
    for (const x of book.extractions) {
      const owner = x.sourceCorporationId;
      if (owner === undefined || x.cancelledAt || input.skip.has(owner)) continue;
      const id = extractionId(x);
      if (seen.has(id)) continue;
      const belt = bookBelt(x, book.structureExpiryHours, label(x.structureId), input.now);
      if (!belt) continue;
      seen.add(id);
      out.set(owner, [...(out.get(owner) ?? []), belt]);
    }
  }
  return out;
}

export interface OwnBookBeltsInput {
  book: Pick<FeederChunkBook, 'extractions' | 'structureExpiryHours'>;
  esi: readonly BoardExtractionSource[];
  names: ReadonlyMap<number, string>;
  now: number;
}

export function ownBookBelts(input: OwnBookBeltsInput): BoardExtractionSource[] {
  const { book, esi, names, now } = input;
  const own = book.extractions.filter((x) => x.sourceCorporationId === undefined && !x.cancelledAt);
  const matched = new Set<SyncExtraction>();
  const listed = esi.map((source) => {
    const x = own.find(
      (o) =>
        o.structureId === source.structureId &&
        Date.parse(o.chunkArrivalTime) === source.chunkArrivalMs
    );
    if (!x) return source;
    matched.add(x);
    return { ...source, ...beltFacts(x, book.structureExpiryHours) };
  });
  const nameOf = (x: SyncExtraction) =>
    names.get(x.structureId) ??
    esi.find((source) => source.structureId === x.structureId)?.subject ??
    `Moon ${x.moonId}`;
  const fractured = own.flatMap((x) => {
    if (matched.has(x) || !(Date.parse(x.naturalDecayTime) <= now)) return [];
    const belt = bookBelt(x, book.structureExpiryHours, nameOf(x), now);
    return belt ? [belt] : [];
  });
  return [...listed, ...fractured];
}
