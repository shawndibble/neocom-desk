import { describe, expect, it } from 'vitest';
import type { BoardExtractionSource } from '../corp/board';
import type { SyncExtraction } from './sync';
import { feederChunksByCorporation, ownBookBelts, type FeederChunkBook } from './feederChunks';

const OWNER_A = 98000002;
const OWNER_B = 98000003;
const NOW = Date.parse('2026-11-12T08:00:00Z');
const moonName = (id: number) => `moon:${id}`;

const chunk = (over: Partial<SyncExtraction> = {}): SyncExtraction => ({
  structureId: 7001,
  moonId: 40000001,
  extractionStartTime: '2026-11-01T00:00:00.000Z',
  chunkArrivalTime: '2026-11-15T00:00:00.000Z',
  naturalDecayTime: '2026-11-15T03:00:00.000Z',
  sourceCorporationId: OWNER_A,
  ...over,
});
const book = (extractions: SyncExtraction[], feeders: FeederChunkBook['feeders'] = []) => ({
  extractions,
  feeders,
});
const run = (books: FeederChunkBook[], skip: number[] = []) =>
  feederChunksByCorporation({ books, skip: new Set(skip), moonName, now: NOW });

describe('feederChunksByCorporation', () => {
  it("lists each Feeder's chunks under its corporation, as board sources", () => {
    const out = run([book([chunk(), chunk({ structureId: 7002, sourceCorporationId: OWNER_B })])]);
    expect([...out.keys()].sort()).toEqual([OWNER_A, OWNER_B]);
    expect(out.get(OWNER_A)).toEqual([
      {
        structureId: 7001,
        subject: 'moon:40000001',
        chunkArrivalMs: Date.parse('2026-11-15T00:00:00Z'),
        naturalDecayMs: Date.parse('2026-11-15T03:00:00Z'),
        extractionStartMs: Date.parse('2026-11-01T00:00:00Z'),
      },
    ]);
  });

  it("leaves out the book's own chunks, cancelled ones, and a corporation read straight from ESI", () => {
    const out = run(
      [
        book([
          chunk({ sourceCorporationId: undefined }),
          chunk({ structureId: 7003, cancelledAt: '2026-11-05T00:00:00.000Z' }),
          chunk({ structureId: 7002, sourceCorporationId: OWNER_B }),
        ]),
      ],
      [OWNER_B]
    );
    expect(out.size).toBe(0);
  });

  it('leaves out a belt that has expired, so a Feeder with only past pops adds nothing', () => {
    const out = run([
      book([
        chunk({
          extractionStartTime: '2026-10-01T00:00:00.000Z',
          chunkArrivalTime: '2026-10-15T00:00:00.000Z',
          naturalDecayTime: '2026-10-15T03:00:00.000Z',
        }),
      ]),
    ]);
    expect(out.size).toBe(0);
  });

  describe('a belt past its auto-fracture', () => {
    const popped = (over: Partial<SyncExtraction> = {}) =>
      chunk({
        chunkArrivalTime: '2026-11-11T00:00:00.000Z',
        naturalDecayTime: '2026-11-11T03:00:00.000Z',
        ...over,
      });
    const runWith = (x: SyncExtraction, structureExpiryHours?: Record<string, number>) =>
      feederChunksByCorporation({
        books: [{ ...book([x]), ...(structureExpiryHours ? { structureExpiryHours } : {}) }],
        skip: new Set(),
        moonName,
        now: NOW,
      }).get(OWNER_A);

    it('stays listed while its belt is minable, carrying what ends the belt', () => {
      expect(
        runWith(
          popped({
            laserFiredAt: '2026-11-11T01:00:00.000Z',
            fullyMined: { by: 1, byName: 'Officer', at: '2026-11-12T20:00:00.000Z' },
          }),
          { 7001: 72 }
        )
      ).toEqual([
        expect.objectContaining({
          laserFiredMs: Date.parse('2026-11-11T01:00:00Z'),
          fullyMinedMs: Date.parse('2026-11-12T20:00:00Z'),
          expiryHours: 72,
        }),
      ]);
    });

    it('leaves once the refinery’s own expiry has passed, or once it is marked Fully Mined', () => {
      expect(runWith(popped())).toHaveLength(1);
      expect(runWith(popped(), { 7001: 24 })).toBeUndefined();
      expect(
        runWith(
          popped({ fullyMined: { by: 1, byName: 'Officer', at: '2026-11-11T10:00:00.000Z' } })
        )
      ).toBeUndefined();
    });
  });

  it('names a refinery by its own book’s officer label, then the structure name the grant read', () => {
    const out = run([
      book(
        [chunk(), chunk({ structureId: 7002 })],
        [
          {
            refineryLabels: { 7001: { label: 'Home rock', setAt: '2026-11-02T00:00:00.000Z' } },
            refineryStructures: {
              7001: { name: 'Efa - Tatara', checkedAt: 1 },
              7002: { name: 'Efa - Athanor', checkedAt: 1 },
            },
          },
        ]
      ),
    ]);
    expect(out.get(OWNER_A)?.map((x) => x.subject)).toEqual(['Home rock', 'Efa - Athanor']);
  });

  it("never names one book's refinery with another book's label", () => {
    const out = run([
      book([chunk()]),
      book(
        [chunk({ structureId: 9001, sourceCorporationId: OWNER_B })],
        [{ refineryLabels: { 7001: { label: 'Not yours', setAt: '2026-11-02T00:00:00.000Z' } } }]
      ),
    ]);
    expect(out.get(OWNER_A)?.[0]?.subject).toBe('moon:40000001');
  });

  it('lists one Extraction once, however many books hold it', () => {
    expect(run([book([chunk()]), book([chunk()])]).get(OWNER_A)).toHaveLength(1);
  });

  it('drops a chunk whose times do not parse rather than placing it at the epoch', () => {
    expect(run([book([chunk({ chunkArrivalTime: 'soon' })])]).size).toBe(0);
  });
});

describe('ownBookBelts', () => {
  const own = (over: Partial<SyncExtraction> = {}) =>
    chunk({
      sourceCorporationId: undefined,
      chunkArrivalTime: '2026-11-11T00:00:00.000Z',
      naturalDecayTime: '2026-11-11T03:00:00.000Z',
      ...over,
    });
  const esi = (over: Partial<BoardExtractionSource> = {}): BoardExtractionSource => ({
    structureId: 7001,
    subject: 'Efa - Tatara',
    chunkArrivalMs: Date.parse('2026-11-15T00:00:00Z'),
    naturalDecayMs: Date.parse('2026-11-15T03:00:00Z'),
    ...over,
  });
  const runOwn = (
    extractions: SyncExtraction[],
    listed: BoardExtractionSource[],
    structureExpiryHours?: Record<string, number>
  ) =>
    ownBookBelts({
      book: { extractions, ...(structureExpiryHours ? { structureExpiryHours } : {}) },
      esi: listed,
      names: new Map([[7001, 'Efa - Tatara']]),
      moonName,
      now: NOW,
    });

  it('keeps a belt ESI dropped at its auto-fracture until the refinery’s expiry, under ESI’s refinery name', () => {
    expect(runOwn([own({ laserFiredAt: '2026-11-11T01:00:00.000Z' })], [], { 7001: 72 })).toEqual([
      {
        structureId: 7001,
        subject: 'Efa - Tatara',
        chunkArrivalMs: Date.parse('2026-11-11T00:00:00Z'),
        naturalDecayMs: Date.parse('2026-11-11T03:00:00Z'),
        extractionStartMs: Date.parse('2026-11-01T00:00:00Z'),
        laserFiredMs: Date.parse('2026-11-11T01:00:00Z'),
        expiryHours: 72,
      },
    ]);
    expect(runOwn([own()], [], { 7001: 24 })).toEqual([]);
  });

  it('ends the belt once an officer marks it Fully Mined', () => {
    const mined = own({ fullyMined: { by: 1, byName: 'Officer', at: '2026-11-11T10:00:00.000Z' } });
    expect(runOwn([mined], [])).toEqual([]);
  });

  it('gives ESI’s current extraction the book’s laser, mark and expiry, matched by refinery and arrival, beside the refinery’s last belt', () => {
    const current = own({
      chunkArrivalTime: '2026-11-15T00:00:00.000Z',
      naturalDecayTime: '2026-11-15T03:00:00.000Z',
      laserFiredAt: '2026-11-15T01:00:00.000Z',
    });
    const previous = own({ laserFiredAt: '2026-11-11T00:30:00.000Z' });
    expect(runOwn([current, previous], [esi()], { 7001: 60 })).toEqual([
      esi({
        extractionStartMs: Date.parse('2026-11-01T00:00:00Z'),
        laserFiredMs: Date.parse('2026-11-15T01:00:00Z'),
        expiryHours: 60,
      }),
      expect.objectContaining({
        chunkArrivalMs: Date.parse('2026-11-11T00:00:00Z'),
        laserFiredMs: Date.parse('2026-11-11T00:30:00Z'),
      }),
    ]);
  });

  it('never lends one cycle’s book facts to another cycle on the same refinery', () => {
    const later = own({
      chunkArrivalTime: '2026-11-20T00:00:00.000Z',
      naturalDecayTime: '2026-11-20T03:00:00.000Z',
      laserFiredAt: '2026-11-20T01:00:00.000Z',
    });
    expect(runOwn([later], [esi()], { 7001: 60 })).toEqual([esi()]);
  });

  it('adds nothing for a feeder’s or a cancelled extraction, or one ESI no longer lists before its auto-fracture', () => {
    expect(
      runOwn(
        [
          own({ sourceCorporationId: OWNER_A }),
          own({ cancelledAt: '2026-11-10T00:00:00.000Z' }),
          own({
            chunkArrivalTime: '2026-11-13T00:00:00.000Z',
            naturalDecayTime: '2026-11-13T03:00:00.000Z',
          }),
        ],
        []
      )
    ).toEqual([]);
  });

  it('names a refinery ESI cannot name by its moon', () => {
    expect(runOwn([own({ structureId: 7009 })], [])[0]?.subject).toBe('moon:40000001');
  });
});
