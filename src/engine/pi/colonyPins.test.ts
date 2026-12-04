import { describe, it, expect } from 'vitest';
import {
  pinRole,
  extractorProgramsFromPins,
  hasUnverifiedExtractors,
  factorySchematicId,
  groupFactoryPins,
  colonyPinLoad,
  colonyStatusFromPins,
  colonyStorageFill,
  colonyStorageContents,
} from '@/engine/pi/colonyPins';
import { colonyStatus } from '@/engine/pi/colonyStatus';
import type { PlanetPin } from '@/esi/endpoints';
import { piFixture } from '@/sde/__fixtures__/pi';

const extractorHeads = [{ head_id: 1, latitude: 0, longitude: 0 }];

describe('pinRole', () => {
  it('identifies an extractor pin', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
    };
    expect(pinRole(pin)).toBe('extractor');
  });

  it('identifies a factory pin', () => {
    const pin: PlanetPin = {
      pin_id: 2,
      type_id: 101,
      latitude: 0,
      longitude: 0,
      factory_details: { schematic_id: 5 },
    };
    expect(pinRole(pin)).toBe('factory');
  });

  it('falls back to other for storage/command-center pins', () => {
    const pin: PlanetPin = { pin_id: 3, type_id: 102, latitude: 0, longitude: 0 };
    expect(pinRole(pin)).toBe('other');
  });

  it('identifies a factory pin from a top-level schematic_id with no factory_details', () => {
    const pin: PlanetPin = {
      pin_id: 4,
      type_id: 2481,
      latitude: 0,
      longitude: 0,
      schematic_id: 131,
    };
    expect(pinRole(pin)).toBe('factory');
  });
});

describe('factorySchematicId', () => {
  it('reads the nested factory_details.schematic_id when present', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 101,
      latitude: 0,
      longitude: 0,
      factory_details: { schematic_id: 5 },
    };
    expect(factorySchematicId(pin)).toBe(5);
  });

  it('falls back to the top-level schematic_id when factory_details is absent', () => {
    const pin: PlanetPin = {
      pin_id: 4,
      type_id: 2481,
      latitude: 0,
      longitude: 0,
      schematic_id: 131,
    };
    expect(factorySchematicId(pin)).toBe(131);
  });

  it('is undefined for a pin with neither', () => {
    const pin: PlanetPin = { pin_id: 3, type_id: 102, latitude: 0, longitude: 0 };
    expect(factorySchematicId(pin)).toBeUndefined();
  });
});

describe('extractorProgramsFromPins', () => {
  it('converts an extractor pin with a valid expiry_time', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      expiry_time: '2026-09-05T00:00:00Z',
      extractor_details: { heads: extractorHeads },
    };
    expect(extractorProgramsFromPins([pin])).toEqual([
      { pinId: 1, expiryTimeMs: Date.parse('2026-09-05T00:00:00Z') },
    ]);
  });

  it('populates the install-time yield baseline, converting cycle_time seconds to ms', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      install_time: '2026-08-22T00:00:00Z',
      expiry_time: '2026-09-05T00:00:00Z',
      extractor_details: { heads: extractorHeads, cycle_time: 1800, qty_per_cycle: 6965 },
    };
    expect(extractorProgramsFromPins([pin])).toEqual([
      {
        pinId: 1,
        expiryTimeMs: Date.parse('2026-09-05T00:00:00Z'),
        installTimeMs: Date.parse('2026-08-22T00:00:00Z'),
        cycleTimeMs: 1_800_000,
        qtyPerCycle: 6965,
      },
    ]);
  });

  it('still includes a pin with a valid expiry but no yield baseline, so colony health is unaffected', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      expiry_time: '2026-09-05T00:00:00Z',
      extractor_details: { heads: extractorHeads },
    };
    const [program] = extractorProgramsFromPins([pin]);
    expect(program).toEqual({ pinId: 1, expiryTimeMs: Date.parse('2026-09-05T00:00:00Z') });
    expect(program.qtyPerCycle).toBeUndefined();
    expect(program.cycleTimeMs).toBeUndefined();
    expect(program.installTimeMs).toBeUndefined();
  });

  it('leaves installTimeMs undefined for an unparseable install_time rather than producing NaN', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      install_time: 'not-a-date',
      expiry_time: '2026-09-05T00:00:00Z',
      extractor_details: { heads: extractorHeads, cycle_time: 1800, qty_per_cycle: 6965 },
    };
    expect(extractorProgramsFromPins([pin])[0].installTimeMs).toBeUndefined();
  });

  it('excludes a pin with no extractor_details (spec-legal: heads is the only required key elsewhere)', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      expiry_time: '2026-09-05T00:00:00Z',
    };
    expect(extractorProgramsFromPins([pin])).toEqual([]);
  });

  it('excludes an extractor pin missing expiry_time rather than substituting a default', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
    };
    expect(extractorProgramsFromPins([pin])).toEqual([]);
  });

  it('excludes a pin with an unparseable expiry_time rather than producing NaN', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      expiry_time: 'not-a-date',
      extractor_details: { heads: extractorHeads },
    };
    expect(extractorProgramsFromPins([pin])).toEqual([]);
  });
});

describe('groupFactoryPins', () => {
  const factory = (id: number, schematicId?: number): PlanetPin => ({
    pin_id: id,
    type_id: 2481,
    latitude: 0,
    longitude: 0,
    factory_details:
      schematicId !== undefined
        ? { schematic_id: schematicId }
        : ({} as PlanetPin['factory_details']),
  });

  it('collapses two pins running the same schematic into one group with count 2', () => {
    expect(groupFactoryPins([factory(1, 5), factory(2, 5)])).toEqual([
      { schematicId: 5, count: 2 },
    ]);
  });

  it('keeps distinct schematics as separate groups in first-appearance order', () => {
    expect(groupFactoryPins([factory(1, 7), factory(2, 5), factory(3, 7)])).toEqual([
      { schematicId: 7, count: 2 },
      { schematicId: 5, count: 1 },
    ]);
  });

  it('groups pins with no resolvable schematic id together under undefined, not dropped', () => {
    expect(groupFactoryPins([factory(1), factory(2, 5), factory(3)])).toEqual([
      { schematicId: undefined, count: 2 },
      { schematicId: 5, count: 1 },
    ]);
  });

  it('excludes extractor and other-role pins entirely', () => {
    const extractor: PlanetPin = {
      pin_id: 9,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
    };
    const other: PlanetPin = { pin_id: 10, type_id: 102, latitude: 0, longitude: 0 };
    expect(groupFactoryPins([extractor, other, factory(1, 5)])).toEqual([
      { schematicId: 5, count: 1 },
    ]);
  });

  it('excludes a pin with extractor_details even if it also carries a stray top-level schematic_id', () => {
    const oddPin: PlanetPin = {
      pin_id: 11,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
      schematic_id: 5,
    };
    expect(groupFactoryPins([oddPin])).toEqual([]);
  });

  it('returns an empty array for pins with no factories', () => {
    const other: PlanetPin = { pin_id: 1, type_id: 102, latitude: 0, longitude: 0 };
    expect(groupFactoryPins([other])).toEqual([]);
  });
});

describe('hasUnverifiedExtractors', () => {
  it('is false when every extractor pin has a valid program', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      expiry_time: '2026-09-05T00:00:00Z',
      extractor_details: { heads: extractorHeads },
    };
    expect(hasUnverifiedExtractors([pin])).toBe(false);
  });

  it('is false for a colony with no extractor pins at all', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      factory_details: { schematic_id: 5 },
    };
    expect(hasUnverifiedExtractors([pin])).toBe(false);
  });

  it('is true when an extractor pin is missing expiry_time — a status computed from the rest would overclaim confidence', () => {
    const pin: PlanetPin = {
      pin_id: 1,
      type_id: 100,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
    };
    expect(hasUnverifiedExtractors([pin])).toBe(true);
  });
});

describe('colonyPinLoad', () => {
  const pi = piFixture();
  const head = (id: number) => ({ head_id: id, latitude: 0, longitude: 0 });
  const pin = (pin_id: number, type_id: number, extra: Partial<PlanetPin> = {}): PlanetPin => ({
    pin_id,
    type_id,
    latitude: 0,
    longitude: 0,
    ...extra,
  });

  it('counts a live colony’s own pins by kind, and its heads one by one', () => {
    const result = colonyPinLoad(
      [
        pin(1, 3068, { extractor_details: { heads: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(head) } }),
        pin(2, 3068, { extractor_details: { heads: [1, 2, 3].map(head) } }),
        pin(3, 2481, { factory_details: { schematic_id: 133 } }),
        pin(4, 2480, { factory_details: { schematic_id: 65 } }),
        pin(5, 2256),
      ],
      pi
    );
    expect(result.counts).toEqual({
      extractorControlUnit: 2,
      basic: 1,
      advanced: 1,
      launchpad: 1,
    });
    expect(result.extractorHeads).toBe(13);
    expect(result.unknownTypeIds).toEqual([]);
    expect(result.load).toEqual({
      cpu: 2 * 400 + 13 * 110 + 200 + 500 + 3_600,
      powergrid: 2 * 2_600 + 13 * 550 + 800 + 700 + 700,
    });
  });

  it('does not flag the Command Center every colony has', () => {
    const result = colonyPinLoad([pin(1, 2254), pin(2, 2256)], pi);
    expect(result.counts).toEqual({ launchpad: 1 });
    expect(result.unknownTypeIds).toEqual([]);
  });

  it('names a pin it genuinely cannot classify instead of dropping it silently', () => {
    const result = colonyPinLoad([pin(1, 999_999), pin(2, 2256)], pi);
    expect(result.counts).toEqual({ launchpad: 1 });
    expect(result.unknownTypeIds).toEqual([999999]);
  });

  it('reports a repeated unknown typeID once', () => {
    const result = colonyPinLoad([pin(1, 999_999), pin(2, 999_999)], pi);
    expect(result.unknownTypeIds).toEqual([999999]);
  });

  it('charges no heads for an extractor pin ESI sent without any', () => {
    const result = colonyPinLoad([pin(1, 3068)], pi);
    expect(result.extractorHeads).toBe(0);
    expect(result.load).toEqual({ cpu: 400, powergrid: 2_600 });
  });

  describe('newLinkLoad', () => {
    const equator = (pinId: number, typeId: number, longitude: number) =>
      pin(pinId, typeId, { latitude: Math.PI / 2, longitude });
    const spread = [equator(1, 2256, 0), equator(2, 2481, 0.1), equator(3, 2481, 0.25)];
    const chain = [
      { source_pin_id: 1, destination_pin_id: 2, link_level: 0 },
      { source_pin_id: 2, destination_pin_id: 3, link_level: 0 },
    ];

    it('prices a link this colony has not built at its own longest hop', () => {
      const result = colonyPinLoad(spread, pi, chain, 1_000);
      expect(result.linkLoad?.cpu).toBeCloseTo(15 + 20 + 15 + 30, 6);
      expect(result.newLinkLoad?.cpu).toBeCloseTo(45, 6);
      expect(result.newLinkLoad?.powergrid).toBeCloseTo(32.5, 6);
    });

    it('measures only the links it could price, not the ones ESI merely listed', () => {
      const dangling = [...chain, { source_pin_id: 3, destination_pin_id: 99, link_level: 0 }];
      const result = colonyPinLoad(spread, pi, dangling, 1_000);
      expect(result.linkCount).toBe(3);
      expect(result.newLinkLoad?.cpu).toBeCloseTo(45, 6);
    });

    it('is null on a colony with no link to measure, rather than a free one', () => {
      const result = colonyPinLoad(spread, pi, [], 1_000);
      expect(result.linkLoad).toEqual({ cpu: 0, powergrid: 0 });
      expect(result.newLinkLoad).toBeNull();
    });

    it('is null when the planet’s radius never resolved, like the total beside it', () => {
      const result = colonyPinLoad(spread, pi, chain, null);
      expect(result.linkLoad).toBeNull();
      expect(result.newLinkLoad).toBeNull();
    });
  });
});

describe('colonyStatusFromPins', () => {
  const ex = (id: number, expiry?: string): PlanetPin =>
    ({
      pin_id: id,
      type_id: 1,
      latitude: 0,
      longitude: 0,
      extractor_details: { heads: extractorHeads },
      ...(expiry ? { expiry_time: expiry } : {}),
    }) as PlanetPin;

  it('equals colonyStatus over the extractor programs', () => {
    const pins = [ex(1, '2026-01-02T00:00:00Z'), ex(2)];
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(colonyStatusFromPins(pins, now)).toEqual(
      colonyStatus(extractorProgramsFromPins(pins), now)
    );
    expect(colonyStatusFromPins(pins, now).soonestExpiryMs).toBe(
      Date.parse('2026-01-02T00:00:00Z')
    );
  });

  it('reads an empty pin list as idle:false, no expiry', () => {
    expect(colonyStatusFromPins([], 0)).toEqual({ idle: false, soonestExpiryMs: null });
  });
});

describe('colonyStorageFill', () => {
  const pi = piFixture({
    raw: [{ typeID: 2268, name: 'Aqueous Liquids', volume: 0.01, planetTypes: ['temperate'] }],
  });
  const pin = (pin_id: number, type_id: number, contents?: PlanetPin['contents']): PlanetPin => ({
    pin_id,
    type_id,
    latitude: 0,
    longitude: 0,
    ...(contents ? { contents } : {}),
  });

  it('adds the Launchpad and Storage Facility capacity and what they hold', () => {
    expect(
      colonyStorageFill(
        [
          pin(1, 2256, [{ type_id: 2268, amount: 500_000 }]),
          pin(2, 2562, [{ type_id: 2268, amount: 100_000 }]),
        ],
        pi
      )
    ).toEqual({ usedM3: 6_000, capacityM3: 22_000 });
  });

  it('leaves factory, extractor and Command Center contents out', () => {
    expect(
      colonyStorageFill(
        [
          pin(1, 2256),
          pin(2, 2481, [{ type_id: 2268, amount: 3_000 }]),
          pin(3, 2254, [{ type_id: 2268, amount: 9_000 }]),
        ],
        pi
      )
    ).toEqual({ usedM3: 0, capacityM3: 10_000 });
  });

  it('is zero capacity for a colony with no storage pin', () => {
    expect(colonyStorageFill([pin(1, 3068)], pi)).toEqual({ usedM3: 0, capacityM3: 0 });
  });

  it('is unknown when a held item is not a planetary commodity', () => {
    expect(colonyStorageFill([pin(1, 2256, [{ type_id: 34, amount: 1 }])], pi)).toBeNull();
  });
});

describe('colonyStorageContents', () => {
  const pin = (pin_id: number, type_id: number, contents?: PlanetPin['contents']): PlanetPin => ({
    pin_id,
    type_id,
    latitude: 0,
    longitude: 0,
    ...(contents ? { contents } : {}),
  });
  const pi = piFixture({});

  it('sums units per type across storage pins and prices them', () => {
    const lines = colonyStorageContents(
      [
        pin(1, 2256, [{ type_id: 2268, amount: 500 }]),
        pin(2, 2562, [
          { type_id: 2268, amount: 100 },
          { type_id: 2389, amount: 10 },
        ]),
      ],
      pi,
      { 2268: 2, 2389: 1000 }
    );
    expect(lines).toEqual([
      { typeId: 2389, units: 10, iskValue: 10_000 },
      { typeId: 2268, units: 600, iskValue: 1_200 },
    ]);
  });

  it('leaves factory, extractor and Command Center contents out', () => {
    const lines = colonyStorageContents(
      [
        pin(1, 2481, [{ type_id: 2268, amount: 3_000 }]),
        pin(2, 2254, [{ type_id: 2268, amount: 9 }]),
      ],
      pi,
      { 2268: 2 }
    );
    expect(lines).toEqual([]);
  });

  it('keeps unpriced types with no value, after the priced ones, and ignores empty stacks', () => {
    const lines = colonyStorageContents(
      [
        pin(1, 2256, [
          { type_id: 2268, amount: 5 },
          { type_id: 2389, amount: 7 },
          { type_id: 3645, amount: 0 },
        ]),
      ],
      pi,
      { 2268: 2 }
    );
    expect(lines).toEqual([
      { typeId: 2268, units: 5, iskValue: 10 },
      { typeId: 2389, units: 7, iskValue: null },
    ]);
  });

  it('carries no values at all when there are no prices', () => {
    const lines = colonyStorageContents([pin(1, 2256, [{ type_id: 2268, amount: 5 }])], pi, null);
    expect(lines).toEqual([{ typeId: 2268, units: 5, iskValue: null }]);
  });
});
