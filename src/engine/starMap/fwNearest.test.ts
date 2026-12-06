import { describe, expect, it } from 'vitest';
import { FW_ENEMY, fwMatches, parseFwSystems, type FwFilter } from './fwNearest';

const any: FwFilter = { side: 'any', pilotFaction: null, minContested: 0, vulnerableOnly: false };
const held = (faction: 'caldari' | 'gallente', contested = 10, vulnerable = false) => ({
  faction,
  contested,
  vulnerable,
});

describe('FW_ENEMY', () => {
  it('pairs each empire with the other side of its warzone', () => {
    expect(FW_ENEMY).toEqual({
      amarr: 'minmatar',
      minmatar: 'amarr',
      caldari: 'gallente',
      gallente: 'caldari',
    });
  });
});

describe('fwMatches', () => {
  it('keeps every warzone system with no filter set', () => {
    expect(fwMatches(held('caldari'), any)).toBe(true);
  });

  it('keeps enemy-held systems for an enlisted pilot', () => {
    const filter: FwFilter = { ...any, side: 'enemy', pilotFaction: 'caldari' };
    expect(fwMatches(held('gallente'), filter)).toBe(true);
    expect(fwMatches(held('caldari'), filter)).toBe(false);
  });

  it('keeps own-side systems for an enlisted pilot', () => {
    const filter: FwFilter = { ...any, side: 'own', pilotFaction: 'caldari' };
    expect(fwMatches(held('caldari'), filter)).toBe(true);
    expect(fwMatches(held('gallente'), filter)).toBe(false);
  });

  it('drops the other warzone when filtering by side', () => {
    const filter: FwFilter = { ...any, side: 'enemy', pilotFaction: 'caldari' };
    expect(fwMatches({ faction: 'amarr', contested: 0, vulnerable: false }, filter)).toBe(false);
  });

  it('ignores the side when the pilot is not enlisted with an empire', () => {
    expect(fwMatches(held('caldari'), { ...any, side: 'enemy' })).toBe(true);
  });

  it('keeps systems at or over the contested share', () => {
    const filter: FwFilter = { ...any, minContested: 50 };
    expect(fwMatches(held('caldari', 50), filter)).toBe(true);
    expect(fwMatches(held('caldari', 49), filter)).toBe(false);
  });

  it('keeps only vulnerable systems when asked', () => {
    const filter: FwFilter = { ...any, vulnerableOnly: true };
    expect(fwMatches(held('caldari', 100, true), filter)).toBe(true);
    expect(fwMatches(held('caldari', 100), filter)).toBe(false);
  });
});

describe('parseFwSystems', () => {
  it('reads the occupier, contested share and vulnerable state', () => {
    const values = parseFwSystems([
      {
        solar_system_id: 1,
        occupier_faction_id: 500001,
        owner_faction_id: 500001,
        victory_points: 30,
        victory_points_threshold: 120,
        contested: 'contested',
      },
      {
        solar_system_id: 2,
        occupier_faction_id: 500004,
        owner_faction_id: 500004,
        victory_points: 200,
        victory_points_threshold: 120,
        contested: 'vulnerable',
      },
      {
        solar_system_id: 3,
        occupier_faction_id: 500010,
        owner_faction_id: 500010,
        victory_points: 0,
        victory_points_threshold: 0,
        contested: 'uncontested',
      },
    ] as never);
    expect([...values]).toEqual([
      [1, { faction: 'caldari', contested: 25, vulnerable: false }],
      [2, { faction: 'gallente', contested: 100, vulnerable: true }],
    ]);
  });
});
