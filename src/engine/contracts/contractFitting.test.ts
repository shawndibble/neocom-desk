import { describe, expect, it } from 'vitest';
import type { EftSlotLookup } from '@/engine/fittings/eftLoader';
import type { HullSlotCounts } from '@/engine/fittings/fitCurrency';
import {
  inferContractFitting,
  type ContractFittingData,
  type ContractFittingItem,
} from './contractFitting';

const HULL = 587;
const OTHER_HULL = 588;
const STRATEGIC_CRUISER = 29984;
const UNKNOWN_HULL = 999;
const GUN = 100;
const WEB = 200;
const PLATE = 300;
const RIG = 400;
const DRONE = 500;
const SUBSYSTEM = 600;
const AMMO = 700;
const SPARE = 800;

const SLOTS: EftSlotLookup = {
  [GUN]: 'high',
  [WEB]: 'medium',
  [PLATE]: 'low',
  [RIG]: 'rig',
  [DRONE]: 'drone',
  [SUBSYSTEM]: 'subsystem',
};

const HULL_SLOTS: Record<number, HullSlotCounts> = {
  [HULL]: { high: 3, medium: 2, low: 2, rig: 3 },
  [OTHER_HULL]: { high: 4, medium: 4, low: 4, rig: 3 },
  [STRATEGIC_CRUISER]: { high: 0, medium: 0, low: 0, rig: 3 },
};

const DATA: ContractFittingData = {
  slotByTypeId: SLOTS,
  isShip: (typeId) => typeId in HULL_SLOTS || typeId === UNKNOWN_HULL,
  hullSlots: (typeId) => HULL_SLOTS[typeId] ?? null,
};

function line(typeId: number, quantity = 1, isIncluded = true): ContractFittingItem {
  return { typeId, quantity, isIncluded };
}

describe('inferContractFitting', () => {
  it('places every module of an exact fit in a slot of its own kind', () => {
    const parts = inferContractFitting(
      [line(HULL), line(GUN, 3), line(WEB, 2), line(PLATE), line(PLATE), line(RIG, 3)],
      DATA
    );
    expect(parts?.hullTypeId).toBe(HULL);
    expect(parts?.modules.map(({ slot, slotIndex, typeId }) => [slot, slotIndex, typeId])).toEqual([
      ['high', 0, GUN],
      ['high', 1, GUN],
      ['high', 2, GUN],
      ['medium', 0, WEB],
      ['medium', 1, WEB],
      ['low', 0, PLATE],
      ['low', 1, PLATE],
      ['rig', 0, RIG],
      ['rig', 1, RIG],
      ['rig', 2, RIG],
    ]);
    expect(parts?.cargo).toEqual([]);
    expect(parts?.drones).toEqual([]);
  });

  it('offers a fit that leaves slots empty', () => {
    const parts = inferContractFitting([line(HULL), line(GUN, 2)], DATA);
    expect(parts?.modules).toHaveLength(2);
  });

  it('puts charges and other loose items in cargo and drones in the drone bay', () => {
    const parts = inferContractFitting(
      [line(HULL), line(GUN), line(AMMO, 2000), line(SPARE, 4), line(DRONE, 25)],
      DATA
    );
    expect(parts?.cargo).toEqual([
      { typeId: AMMO, quantity: 2000 },
      { typeId: SPARE, quantity: 4 },
    ]);
    expect(parts?.drones).toEqual([{ typeId: DRONE, quantity: 25, state: 'online' }]);
    expect(parts?.modules.every((module) => module.chargeTypeId === undefined)).toBe(true);
  });

  it('ignores what the contract asks for in return', () => {
    const parts = inferContractFitting(
      [line(HULL), line(GUN), line(OTHER_HULL, 1, false), line(GUN, 9, false)],
      DATA
    );
    expect(parts?.hullTypeId).toBe(HULL);
    expect(parts?.modules).toHaveLength(1);
    expect(parts?.cargo).toEqual([]);
  });

  it('is not offered for two hulls', () => {
    expect(inferContractFitting([line(HULL), line(OTHER_HULL), line(GUN)], DATA)).toBeNull();
    expect(inferContractFitting([line(HULL, 2), line(GUN)], DATA)).toBeNull();
    expect(inferContractFitting([line(HULL), line(HULL), line(GUN)], DATA)).toBeNull();
  });

  it('is not offered without a hull', () => {
    expect(inferContractFitting([line(GUN, 3), line(AMMO, 100)], DATA)).toBeNull();
    expect(inferContractFitting([line(HULL, 1, false), line(GUN)], DATA)).toBeNull();
    expect(inferContractFitting([], DATA)).toBeNull();
  });

  it.each([
    ['high', GUN, 4],
    ['medium', WEB, 3],
    ['low', PLATE, 3],
    ['rig', RIG, 4],
  ])('is not offered with more %s modules than the hull has slots', (_rack, typeId, quantity) => {
    expect(inferContractFitting([line(HULL), line(typeId, quantity)], DATA)).toBeNull();
  });

  it('counts a slot kind across separate lines', () => {
    expect(inferContractFitting([line(HULL), line(GUN, 2), line(GUN), line(GUN)], DATA)).toBeNull();
  });

  it('is not offered for a bare hull, or a hull with only loose items', () => {
    expect(inferContractFitting([line(HULL)], DATA)).toBeNull();
    expect(inferContractFitting([line(HULL), line(AMMO, 100), line(DRONE, 5)], DATA)).toBeNull();
  });

  it('is not offered when the hull has no known slot counts', () => {
    expect(inferContractFitting([line(UNKNOWN_HULL), line(GUN)], DATA)).toBeNull();
  });

  it('is not offered when subsystems set the slot counts', () => {
    expect(
      inferContractFitting([line(STRATEGIC_CRUISER), line(SUBSYSTEM, 4), line(RIG, 3)], DATA)
    ).toBeNull();
    expect(inferContractFitting([line(STRATEGIC_CRUISER), line(GUN)], DATA)).toBeNull();
    expect(inferContractFitting([line(HULL), line(GUN), line(SUBSYSTEM)], DATA)).toBeNull();
  });

  it('skips lines with no quantity', () => {
    const parts = inferContractFitting([line(HULL), line(GUN), line(OTHER_HULL, 0)], DATA);
    expect(parts?.hullTypeId).toBe(HULL);
  });
});
