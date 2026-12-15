import { describe, expect, it } from 'vitest';
import { killItemGroups } from './killItems';

const LAUNCHER = 2410;
const MISSILE = 209;
const EXTENDER = 3841;
const DRONE = 2456;
const IMPLANT = 9899;
const SLOTS = {
  [LAUNCHER]: 'high',
  [EXTENDER]: 'medium',
  [DRONE]: 'drone',
} as const;

const item = (item_type_id: number, flag: number, destroyed = 0, dropped = 0) => ({
  item_type_id,
  flag,
  quantity_destroyed: destroyed,
  quantity_dropped: dropped,
  singleton: 0,
});
const groups = (...items: ReturnType<typeof item>[]) =>
  killItemGroups({ ship_type_id: 24698, items }, SLOTS);

describe('killItemGroups', () => {
  it('stacks alike modules and counts how many of the stack dropped', () => {
    expect(groups(item(LAUNCHER, 28, 0, 1), item(LAUNCHER, 27, 1), item(EXTENDER, 19, 1))).toEqual([
      { key: 'high', lines: [{ typeId: LAUNCHER, quantity: 2, dropped: 1 }] },
      { key: 'medium', lines: [{ typeId: EXTENDER, quantity: 1, dropped: 0 }] },
    ]);
  });

  it('counts a charge apart from its launcher, merging both halves of a split stack', () => {
    expect(
      groups(
        item(LAUNCHER, 27, 1),
        item(MISSILE, 27, 0, 30),
        item(MISSILE, 27, 10),
        item(LAUNCHER, 28, 0, 1),
        item(MISSILE, 28, 40)
      )
    ).toEqual([
      {
        key: 'high',
        lines: [
          {
            typeId: LAUNCHER,
            quantity: 2,
            dropped: 1,
            charge: { typeId: MISSILE, quantity: 80, dropped: 30 },
          },
        ],
      },
    ]);
  });

  it('merges bay stacks by type and sends a non-drone in the drone bay to cargo', () => {
    expect(
      groups(
        item(DRONE, 87, 3),
        item(DRONE, 87, 0, 2),
        item(MISSILE, 87, 5),
        item(MISSILE, 5, 0, 7)
      )
    ).toEqual([
      { key: 'drones', lines: [{ typeId: DRONE, quantity: 5, dropped: 2 }] },
      { key: 'cargo', lines: [{ typeId: MISSILE, quantity: 12, dropped: 7 }] },
    ]);
  });

  it('keeps a charge with no module to hold it under its own slot rack', () => {
    expect(groups(item(MISSILE, 29, 4))).toEqual([
      { key: 'high', lines: [{ typeId: MISSILE, quantity: 4, dropped: 0, isCharge: true }] },
    ]);
  });

  it('keeps what the fit view leaves out under other', () => {
    expect(groups(item(IMPLANT, 89, 1), item(EXTENDER, 134, 0, 1))).toEqual([
      {
        key: 'other',
        lines: [
          { typeId: IMPLANT, quantity: 1, dropped: 0 },
          { typeId: EXTENDER, quantity: 1, dropped: 1 },
        ],
      },
    ]);
  });
});
