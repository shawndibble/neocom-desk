import { describe, expect, it } from 'vitest';
import { bakeFittingSlots, unslottedMarketModules } from './fittingSlots.mjs';

const MODULE_GROUP = 1;
const DRONE_GROUP = 2;
const categories = { [MODULE_GROUP]: 7, [DRONE_GROUP]: 18 };
const type = (groupID) => ({ groupID });
const dogma = (_key, ...effectIDs) => ({
  _key,
  dogmaEffects: effectIDs.map((effectID) => ({ effectID })),
});

describe('bakeFittingSlots', () => {
  it('reads each slot from the slot effect of the type', () => {
    const types = Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, type(MODULE_GROUP)]));
    const baked = bakeFittingSlots(
      types,
      [dogma(1, 11), dogma(2, 16, 12), dogma(3, 13), dogma(4, 2663), dogma(5, 3772)],
      categories
    );
    expect(baked).toEqual({ 1: 'low', 2: 'high', 3: 'medium', 4: 'rig', 5: 'subsystem' });
  });

  it('puts every drone in the drone slot, with or without dogma', () => {
    const baked = bakeFittingSlots(
      { 1: type(DRONE_GROUP), 2: type(DRONE_GROUP) },
      [dogma(1, 12)],
      categories
    );
    expect(baked).toEqual({ 1: 'drone', 2: 'drone' });
  });

  it('leaves out types outside the catalogue and types with no slot effect', () => {
    const baked = bakeFittingSlots(
      { 1: type(MODULE_GROUP), 2: type(MODULE_GROUP) },
      [dogma(1, 16), { _key: 2 }, dogma(3, 13)],
      categories
    );
    expect(baked).toEqual({});
  });
});

describe('unslottedMarketModules', () => {
  it('names each market module or subsystem that got no slot', () => {
    const groupCategories = { 1: 7, 2: 32, 3: 8 };
    const types = {
      1: { groupID: 1, name: 'Fitted module' },
      2: { groupID: 1, name: 'Lost module' },
      3: { groupID: 2, name: 'Lost subsystem' },
      4: { groupID: 3, name: 'Charge' },
      5: { groupID: 1, name: 'Off the market' },
    };
    const market = [1, 2, 3, 4].map((typeId) => ({ typeId }));
    expect(unslottedMarketModules(market, types, { 1: 'low' }, groupCategories)).toEqual([
      'Lost module',
      'Lost subsystem',
    ]);
  });
});
