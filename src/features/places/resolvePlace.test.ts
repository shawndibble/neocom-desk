import { describe, expect, it } from 'vitest';
import { classifyPlaceId, classifyPlaceInfoId, placeKey } from './classify';
import { resolvePlace } from './resolve';
import { memoryPlaceSource } from './testSource';

const STRUCTURE = 1_030_000_000_000;
const source = () =>
  memoryPlaceSource({
    stations: { 60003760: { name: 'Jita IV - Moon 4', systemId: 30000142 } },
    structures: { [`7:${STRUCTURE}`]: { name: 'Fort', systemId: 30002187 } },
    systems: { 30000142: { name: 'Jita', security: 0.95 } },
  });

describe('classifyPlaceId', () => {
  it('splits by CCP id block', () => {
    expect(classifyPlaceId(30000142)).toBe('solar_system');
    expect(classifyPlaceId(60003760)).toBe('station');
    expect(classifyPlaceId(STRUCTURE)).toBe('structure');
    expect(classifyPlaceId(12345)).toBeNull();
  });
});

describe('classifyPlaceInfoId', () => {
  it('adds regions to the Place blocks', () => {
    expect(classifyPlaceInfoId(10000002)).toBe('region');
    expect(classifyPlaceInfoId(11000001)).toBe('region');
    expect(classifyPlaceInfoId(12000001)).toBe('region');
    expect(classifyPlaceInfoId(14000001)).toBe('region');
    expect(classifyPlaceInfoId(60003760)).toBe('station');
    expect(classifyPlaceInfoId(STRUCTURE)).toBe('structure');
    expect(classifyPlaceInfoId(30000142)).toBe('solar_system');
  });

  it('is null for a constellation or any other id', () => {
    expect(classifyPlaceInfoId(20000020)).toBeNull();
    expect(classifyPlaceInfoId(500001)).toBeNull();
  });
});

describe('placeKey', () => {
  it('is per asking Character', () => {
    expect(placeKey({ locationId: 5, characterId: 1 })).not.toBe(
      placeKey({ locationId: 5, characterId: 2 })
    );
  });
});

describe('resolvePlace', () => {
  it('a solar system is its own system and is named by the system read', async () => {
    expect(await resolvePlace({ locationId: 30000142, characterId: 7 }, source())).toEqual({
      name: 'Jita',
      systemId: 30000142,
    });
  });

  it('a station reads the station name and system', async () => {
    expect(
      await resolvePlace({ locationId: 60003760, characterId: null, kind: 'station' }, source())
    ).toEqual({ name: 'Jita IV - Moon 4', systemId: 30000142 });
  });

  it('a structure goes through the asking Character', async () => {
    const s = source();
    expect(await resolvePlace({ locationId: STRUCTURE, characterId: 7 }, s)).toEqual({
      name: 'Fort',
      systemId: 30002187,
    });
    expect(s.calls).toContain(`structureSystemId:7:${STRUCTURE}`);
  });

  it('a structure another Character cannot see is unresolved, never borrowed', async () => {
    expect(await resolvePlace({ locationId: STRUCTURE, characterId: 8 }, source())).toEqual({
      name: null,
      systemId: null,
    });
  });

  it('a structure with no Character, and an id that is no place, resolve to nothing', async () => {
    const s = source();
    expect(await resolvePlace({ locationId: STRUCTURE, characterId: null }, s)).toEqual({
      name: null,
      systemId: null,
    });
    expect(await resolvePlace({ locationId: 12345, characterId: 7 }, s)).toEqual({
      name: null,
      systemId: null,
    });
    expect(s.calls).toEqual([]);
  });

  it('the caller kind wins over the id: an orphan item that is really a structure', async () => {
    const orphan = 1_000_000_000;
    const s = memoryPlaceSource({
      structures: { [`7:${orphan}`]: { name: 'Odd', systemId: 30000001 } },
    });
    expect(await resolvePlace({ locationId: orphan, characterId: 7 }, s)).toEqual({
      name: null,
      systemId: null,
    });
    expect(
      await resolvePlace({ locationId: orphan, characterId: 7, kind: 'structure' }, s)
    ).toEqual({
      name: 'Odd',
      systemId: 30000001,
    });
  });

  it('name: false reads only the system', async () => {
    const s = source();
    const place = await resolvePlace({ locationId: 60003760, characterId: 7 }, s, { name: false });
    expect(place).toEqual({ name: null, systemId: 30000142 });
    expect(s.calls).toEqual(['stationSystemId:60003760']);
  });

  it('systemId: false reads only the name', async () => {
    const s = source();
    const place = await resolvePlace({ locationId: 60003760, characterId: 7 }, s, {
      systemId: false,
    });
    expect(place).toEqual({ name: 'Jita IV - Moon 4', systemId: null });
    expect(s.calls).toEqual(['stationName:60003760']);
    expect(
      await resolvePlace({ locationId: 30000142, characterId: 7 }, s, { systemId: false })
    ).toEqual({ name: 'Jita', systemId: null });
  });

  it('settle: a failed name read keeps the system, and a failed system read keeps the name', async () => {
    const failing = { ...source() };
    failing.stationName = () => Promise.reject(new Error('boom'));
    const ref = { locationId: 60003760, characterId: 7 };
    expect(await resolvePlace(ref, failing, { settle: true })).toEqual({
      name: null,
      systemId: 30000142,
    });
    const noSystem = { ...source() };
    noSystem.stationSystemId = () => Promise.reject(new Error('boom'));
    expect(await resolvePlace(ref, noSystem, { settle: true })).toEqual({
      name: 'Jita IV - Moon 4',
      systemId: null,
    });
  });

  it('without settle a throwing read propagates', async () => {
    const failing = { ...source() };
    failing.stationName = () => Promise.reject(new Error('boom'));
    await expect(resolvePlace({ locationId: 60003760, characterId: 7 }, failing)).rejects.toThrow(
      'boom'
    );
  });
});

describe('resolvePlace by the station snapshot', () => {
  const SNAPSHOT_STATION = { name: 'Past The Block', systemId: 30000142 };
  const snapshotSource = (snapshot: Parameters<typeof memoryPlaceSource>[0]['snapshot']) =>
    memoryPlaceSource({
      snapshot,
      stations: { 60099999: { name: 'Somewhere New', systemId: 30000001 } },
      structures: {
        '7:60099998': { name: 'Predates The Snapshot', systemId: 30000002 },
        [`7:${STRUCTURE}`]: { name: 'Fort', systemId: 30002187 },
        '0:70000001': { name: 'Odd', systemId: 30000003 },
      },
    });
  const bySnapshot = { stationRule: 'snapshot' } as const;

  it('a listed station is read from the snapshot alone, whatever its id', async () => {
    const s = snapshotSource({ 70_000_000: SNAPSHOT_STATION });
    expect(await resolvePlace({ locationId: 70_000_000, characterId: 7 }, s, bySnapshot)).toEqual({
      name: 'Past The Block',
      systemId: 30000142,
    });
    expect(s.calls).toEqual(['snapshotStation:70000000']);
  });

  it('an id the readable snapshot lacks is a structure, even inside the NPC block', async () => {
    const s = snapshotSource({});
    expect(await resolvePlace({ locationId: 60_099_998, characterId: 7 }, s, bySnapshot)).toEqual({
      name: 'Predates The Snapshot',
      systemId: 30000002,
    });
    expect(s.calls).toEqual([
      'snapshotStation:60099998',
      'structureName:7:60099998',
      'structureSystemId:7:60099998',
    ]);
  });

  it('a solar system id is not told apart: it is read as a structure', async () => {
    const s = snapshotSource({});
    expect(await resolvePlace({ locationId: 30000142, characterId: 7 }, s, bySnapshot)).toEqual({
      name: null,
      systemId: null,
    });
    expect(s.calls).toContain('structureName:7:30000142');
  });

  it('an unreadable snapshot probes the station first, and falls back to the structure', async () => {
    const s = snapshotSource('unreadable');
    expect(await resolvePlace({ locationId: 60_099_999, characterId: 7 }, s, bySnapshot)).toEqual({
      name: 'Somewhere New',
      systemId: 30000001,
    });
    expect(s.calls.some((call) => call.startsWith('structure'))).toBe(false);
    s.calls.length = 0;
    expect(await resolvePlace({ locationId: 60_099_998, characterId: 7 }, s, bySnapshot)).toEqual({
      name: 'Predates The Snapshot',
      systemId: 30000002,
    });
    expect(s.calls).toEqual([
      'snapshotStation:60099998',
      'stationName:60099998',
      'structureName:7:60099998',
      'structureSystemId:7:60099998',
    ]);
  });

  it('an unreadable snapshot probes the field asked for: the system id when the name is off', async () => {
    const s = snapshotSource('unreadable');
    await resolvePlace({ locationId: 60_099_998, characterId: 7 }, s, {
      ...bySnapshot,
      name: false,
    });
    expect(s.calls).toEqual([
      'snapshotStation:60099998',
      'stationSystemId:60099998',
      'structureSystemId:7:60099998',
    ]);
  });

  it('name: false and systemId: false each skip their read on every branch', async () => {
    const listed = snapshotSource({ 70_000_000: SNAPSHOT_STATION });
    const ref = { locationId: 70_000_000, characterId: 7 };
    expect(await resolvePlace(ref, listed, { ...bySnapshot, name: false })).toEqual({
      name: null,
      systemId: 30000142,
    });
    expect(await resolvePlace(ref, listed, { ...bySnapshot, systemId: false })).toEqual({
      name: 'Past The Block',
      systemId: null,
    });
    const missing = snapshotSource({});
    await resolvePlace({ locationId: 60_099_998, characterId: 7 }, missing, {
      ...bySnapshot,
      systemId: false,
    });
    expect(missing.calls).toEqual(['snapshotStation:60099998', 'structureName:7:60099998']);
  });

  it('with neither field wanted nothing is read, on every branch', async () => {
    const none = { name: false, systemId: false } as const;
    const unreadable = snapshotSource('unreadable');
    await resolvePlace({ locationId: 60_099_998, characterId: 7 }, unreadable, {
      ...bySnapshot,
      ...none,
    });
    expect(unreadable.calls).toEqual(['snapshotStation:60099998']);
    const absent = snapshotSource({});
    await resolvePlace({ locationId: 60_099_998, characterId: 7 }, absent, {
      ...bySnapshot,
      ...none,
    });
    expect(absent.calls).toEqual(['snapshotStation:60099998']);
  });

  it('a Character id of 0 still asks, and a missing Character resolves to nothing', async () => {
    const s = snapshotSource({});
    expect(await resolvePlace({ locationId: 70_000_001, characterId: 0 }, s, bySnapshot)).toEqual({
      name: 'Odd',
      systemId: 30000003,
    });
    expect(
      await resolvePlace({ locationId: 70_000_001, characterId: null }, s, bySnapshot)
    ).toEqual({ name: null, systemId: null });
  });

  it('the caller kind is ignored: the snapshot alone decides', async () => {
    const s = snapshotSource({ 70_000_000: SNAPSHOT_STATION });
    expect(
      await resolvePlace(
        { locationId: 70_000_000, characterId: 7, kind: 'structure' },
        s,
        bySnapshot
      )
    ).toEqual({ name: 'Past The Block', systemId: 30000142 });
  });
});
