import { describe, expect, it } from 'vitest';
import { ARDEN, CORPORATION, MIRA } from './cast';
import { createRoster, makePilot, uidOf } from './pilots';

const EMBC = { id: 98_000_031, name: 'Ember Covenant', ticker: 'EMBC' };

describe('pilots', () => {
  it('makePilot flattens the corp onto the pilot', () => {
    const rhea = makePilot(90_000_021, 'Rhea Callisto', 'WORLD-RHEA', EMBC);
    expect(rhea).toEqual({
      id: 90_000_021,
      name: 'Rhea Callisto',
      ownerHash: 'WORLD-RHEA',
      corpId: EMBC.id,
      corpName: 'Ember Covenant',
      corpTicker: 'EMBC',
    });
  });

  it('uidOf names the Firebase uid for a pilot', () => {
    expect(uidOf(makePilot(5, 'A', 'h', EMBC))).toBe('char:5');
  });

  it('createRoster looks pilots and corps up by id and keeps the world cast', () => {
    const rhea = makePilot(90_000_021, 'Rhea Callisto', 'WORLD-RHEA', EMBC);
    const roster = createRoster([rhea]);
    expect(roster.pilotById(rhea.id)).toBe(rhea);
    expect(roster.pilotById(ARDEN.id)?.name).toBe(ARDEN.name);
    expect(roster.pilotById(1)).toBeUndefined();
    expect(roster.ownerHashById[rhea.id]).toBe('WORLD-RHEA');
    expect(roster.ownerHashById[ARDEN.id]).toBe(ARDEN.ownerHash);
    expect(roster.ownerHashById[MIRA.id]).toBe(MIRA.ownerHash);
    expect(roster.pilotById(MIRA.id)).toBeUndefined();
    expect(roster.corps.map((c) => c.id)).toEqual([CORPORATION.id, EMBC.id]);
  });
});
