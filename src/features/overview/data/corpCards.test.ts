import { DAY_MS, HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import {
  buildCorpBoard,
  type BoardExtractionSource,
  type BoardStructureSource,
} from '@/engine/corp/board';
import {
  moonBelts,
  structureCounts,
  structuresDeadline,
  structuresSeverity,
  structuresView,
} from './corpCards';
import { moonChunksSummary, structuresSummary } from './boardSummary';

const NOW = Date.parse('2026-01-01T00:00:00Z');

function t(key: string, options?: Record<string, unknown>): string {
  if (options === undefined) return key;
  const args = Object.entries(options)
    .map(([name, value]) => `${name}=${String(value)}`)
    .join(',');
  return `${key}(${args})`;
}

function structure(overrides: Partial<BoardStructureSource> = {}): BoardStructureSource {
  return {
    structureId: 1,
    name: 'Home Astrahus',
    fuelExpiresMs: NOW + 30 * DAY_MS,
    state: 'shield_vulnerable',
    stateTimerEndMs: null,
    unanchorsAtMs: null,
    services: [],
    ...overrides,
  };
}

function board(structures: BoardStructureSource[]) {
  return buildCorpBoard({ nowMs: NOW, staleWindowMs: HOUR_MS, structures });
}

const data = (structures: BoardStructureSource[], nowMs = NOW) =>
  structuresView(
    { structures, structureCount: structures.length, needsReauth: false, fetchedAt: null },
    nowMs
  );

describe('structureCounts', () => {
  it('counts reinforcement timers, fuel within three days, and offline services', () => {
    const counts = structureCounts(
      board([
        structure({
          structureId: 1,
          state: 'armor_reinforce',
          stateTimerEndMs: NOW + 20 * HOUR_MS,
        }),
        structure({ structureId: 2, fuelExpiresMs: NOW + 2 * DAY_MS }),
        structure({ structureId: 3, fuelExpiresMs: null }),
        structure({
          structureId: 4,
          services: [{ name: 'Manufacturing Plant', state: 'offline' }],
        }),
      ])
    );
    expect(counts).toEqual({ timers: 1, lowFuel: 2, offline: 1 });
  });
});

describe('structuresSeverity and structuresSummary', () => {
  it('are loading-aware', () => {
    expect(structuresSeverity(null)).toBeNull();
    expect(structuresSummary(t, null)).toBe('overview.board.checking');
  });

  it('lead with a reinforcement timer', () => {
    const d = data([
      structure({ state: 'armor_reinforce', stateTimerEndMs: NOW + 20 * HOUR_MS }),
      structure({ structureId: 2, fuelExpiresMs: NOW + 2 * DAY_MS }),
    ]);
    expect(structuresSeverity(d)).toBe('critical');
    expect(structuresSummary(t, d)).toBe('overview.board.structuresTimers(count=1)');
  });

  it('say how many structures are fine when nothing needs doing', () => {
    const d = data([structure(), structure({ structureId: 2 })]);
    expect(structuresSeverity(d)).toBe('clear');
    expect(structuresSummary(t, d)).toBe('overview.board.structuresFine(count=2)');
  });

  it('say so when the structure list cannot be read', () => {
    const d = structuresView(
      { structures: null, structureCount: 0, needsReauth: false, fetchedAt: null },
      NOW
    );
    expect(structuresSeverity(d)).toBeNull();
    expect(structuresSummary(t, d)).toBe('overview.board.corpUnreadable');
  });
});

describe('structuresDeadline', () => {
  it('offers the soonest timed clock the snapshot can honestly count down', () => {
    const items = board([
      structure({ structureId: 1, fuelExpiresMs: NOW + 5 * DAY_MS }),
      structure({ structureId: 2, state: 'armor_reinforce', stateTimerEndMs: NOW + 20 * HOUR_MS }),
    ]);
    expect(structuresDeadline(items, NOW)).toMatchObject({
      atMs: NOW + 20 * HOUR_MS,
      kind: 'structureTimer',
    });
  });

  it('skips a clock shorter than the cache window, and a dry structure with no instant', () => {
    const items = board([
      structure({ structureId: 1, state: 'hull_reinforce', stateTimerEndMs: NOW + 12 * 60_000 }),
      structure({ structureId: 2, fuelExpiresMs: null }),
    ]);
    expect(structuresDeadline(items, NOW)?.atMs).toBe(NOW + 30 * DAY_MS);
  });
});

describe('structuresView', () => {
  it('judges the stale window against the current instant, not the load', () => {
    const later = NOW + 15 * 60_000;
    const view = data(
      [structure({ state: 'armor_reinforce', stateTimerEndMs: NOW + 65 * 60_000 })],
      later
    );
    const timer = view.items?.find((item) => item.kind === 'structureTimer');
    expect(timer?.withinStaleWindow).toBe(true);
    expect(structuresDeadline(view.items ?? [], later)?.kind).toBe('structureFuel');
  });
});

describe('moon belts', () => {
  const belt = (arrivalHours: number, structureId = 1): BoardExtractionSource => ({
    structureId,
    subject: 'Refinery',
    chunkArrivalMs: NOW + arrivalHours * HOUR_MS,
    naturalDecayMs: NOW + (arrivalHours + 3) * HOUR_MS,
  });
  const moon = (extractions: BoardExtractionSource[] | undefined, readable = true) => ({
    chunks: readable ? [] : null,
    ...(extractions ? { extractions } : {}),
    needsReauth: false,
    fetchedAt: null,
    loadedAt: NOW,
  });

  it('counts Ready and fractured belts as minable and finds the next chunk still extracting', () => {
    const belts = moonBelts([belt(-1), belt(-10, 2), belt(40, 3), belt(20, 4), belt(-100, 5)], NOW);
    expect(belts.minable).toBe(2);
    expect(belts.extracting).toBe(2);
    expect(belts.next?.structureId).toBe(4);
  });

  it('summarises minable belts first, then the next arrival', () => {
    expect(moonChunksSummary(t, moon([belt(-10), belt(40, 2)]), NOW)).toBe(
      'overview.board.moonBeltsMinable(count=1)'
    );
    expect(moonChunksSummary(t, moon([belt(40)]), NOW)).toBe(
      'overview.board.moonChunksNext(when=1d 16h)'
    );
    expect(moonChunksSummary(t, moon(undefined), NOW)).toBe('overview.board.moonChunksNone');
    expect(moonChunksSummary(t, moon(undefined, false), NOW)).toBe('overview.board.corpUnreadable');
  });
});

describe('structuresView with control towers', () => {
  const tower = {
    starbaseId: 5,
    name: 'Tower (Efa)',
    fuelExpiresMs: NOW + DAY_MS,
    reinforcedUntilMs: null,
    unanchorsAtMs: null,
  };
  const unreadable = { structures: null, structureCount: 0, needsReauth: false, fetchedAt: null };

  it('counts towers and builds their fuel clocks', () => {
    const view = structuresView({ ...unreadable, structures: [], structureCount: 2 }, NOW, [tower]);
    expect(view.structureCount).toBe(3);
    expect(view.items?.map((item) => item.id)).toEqual(['fuel:sb5']);
  });

  it('lists towers when the structures list is unreadable, and stays unreadable with none', () => {
    expect(structuresView(unreadable, NOW, [tower]).items).toHaveLength(1);
    expect(structuresView(unreadable, NOW, []).items).toBeNull();
  });
});
