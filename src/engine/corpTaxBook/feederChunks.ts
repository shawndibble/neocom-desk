import type { BoardExtractionSource } from '../corp/board';
import {
  officerLabelsOf,
  refineryLabeler,
  structureNamesOf,
  type StoredRefineryLabel,
  type StoredRefineryStructure,
} from './refinery';
import { beltWindow } from './extraction';
import { extractionId, type SyncExtraction } from './sync';
import { parseInstant } from '../esiInstant';

export interface FeederChunkBook {
  extractions: readonly SyncExtraction[];
  structureExpiryHours?: Readonly<Record<string, number>>;
  feeders: readonly {
    refineryLabels?: Readonly<Record<string, StoredRefineryLabel>>;
    refineryStructures?: Readonly<Record<string, StoredRefineryStructure>>;
  }[];
}

export type MoonName = (moonId: number) => string;

export interface FeederChunksInput {
  books: readonly FeederChunkBook[];
  skip: ReadonlySet<number>;
  moonName: MoonName;
  now: number;
}

function bookLabeler(book: FeederChunkBook, moonName: MoonName): (structureId: number) => string {
  const labels = officerLabelsOf(book.feeders);
  const names = structureNamesOf(book.feeders);
  const moons = new Map(book.extractions.map((x) => [x.structureId, x.moonId]));
  return refineryLabeler({
    officerLabels: (id) => labels.get(id),
    structureName: (id) => names.get(id),
    fallback: (id) => moonName(moons.get(id) ?? id),
  });
}

type ExpiryHours = FeederChunkBook['structureExpiryHours'];

function bookSource(
  x: SyncExtraction,
  expiryHours: ExpiryHours,
  subject: string
): BoardExtractionSource | null {
  const chunkArrivalMs = parseInstant(x.chunkArrivalTime);
  const naturalDecayMs = parseInstant(x.naturalDecayTime);
  if (chunkArrivalMs === null || naturalDecayMs === null) return null;
  const extractionStartMs = parseInstant(x.extractionStartTime);
  const laserFiredMs = parseInstant(x.laserFiredAt);
  const fullyMinedMs = parseInstant(x.fullyMined?.at);
  const hours = expiryHours?.[String(x.structureId)];
  return {
    structureId: x.structureId,
    subject,
    chunkArrivalMs,
    naturalDecayMs,
    ...(extractionStartMs === null ? {} : { extractionStartMs }),
    ...(laserFiredMs === null ? {} : { laserFiredMs }),
    ...(hours === undefined ? {} : { expiryHours: hours }),
    ...(fullyMinedMs === null ? {} : { fullyMinedMs }),
  };
}

function bookBelt(
  x: SyncExtraction,
  expiryHours: ExpiryHours,
  subject: string,
  now: number
): BoardExtractionSource | null {
  const source = bookSource(x, expiryHours, subject);
  return source && beltWindow(source, now).state !== 'expired' ? source : null;
}

export function feederChunksByCorporation(
  input: FeederChunksInput
): Map<number, BoardExtractionSource[]> {
  const out = new Map<number, BoardExtractionSource[]>();
  const seen = new Set<string>();
  for (const book of input.books) {
    const label = bookLabeler(book, input.moonName);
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
  moonName: MoonName;
  now: number;
}

const beltKey = (structureId: number, chunkArrivalMs: number | null) =>
  `${structureId}:${chunkArrivalMs}`;

export function ownBookBelts(input: OwnBookBeltsInput): BoardExtractionSource[] {
  const { book, esi, names, moonName, now } = input;
  const own = new Map(
    book.extractions
      .filter((x) => x.sourceCorporationId === undefined && !x.cancelledAt)
      .map((x) => [beltKey(x.structureId, parseInstant(x.chunkArrivalTime)), x])
  );
  const esiNames = new Map(esi.map((source) => [source.structureId, source.subject]));
  const listed = esi.map((source) => {
    const key = beltKey(source.structureId, source.chunkArrivalMs);
    const x = own.get(key);
    own.delete(key);
    const fromBook = x && bookSource(x, book.structureExpiryHours, source.subject);
    return fromBook ? { ...fromBook, ...source } : source;
  });
  const fractured = [...own.values()].flatMap((x) => {
    const decayMs = parseInstant(x.naturalDecayTime);
    if (decayMs === null || decayMs > now) return [];
    const name = names.get(x.structureId) ?? esiNames.get(x.structureId) ?? moonName(x.moonId);
    const belt = bookBelt(x, book.structureExpiryHours, name, now);
    return belt ? [belt] : [];
  });
  return [...listed, ...fractured];
}
