import { describe, expect, it } from 'vitest';
import type { EngineAsset } from '@/engine/assetTree';
import { fuelStacks } from './fuelStacks';

const OXYGEN = 17887;
const HYDROGEN = 17889;

function asset(over: Partial<EngineAsset> & Pick<EngineAsset, 'item_id' | 'type_id'>): EngineAsset {
  return {
    quantity: 1,
    location_id: 60003760,
    location_type: 'station',
    location_flag: 'Hangar',
    ...over,
  };
}

describe('fuelStacks', () => {
  it('counts only the fuel type', () => {
    const stacks = fuelStacks(
      [
        asset({ item_id: 1, type_id: OXYGEN, quantity: 500 }),
        asset({ item_id: 2, type_id: HYDROGEN, quantity: 900 }),
      ],
      OXYGEN
    );
    expect(stacks).toEqual([{ rootId: 60003760, rootType: 'station', quantity: 500, ship: null }]);
  });

  it('finds fuel in a ship fuel bay and in its cargo hold', () => {
    const stacks = fuelStacks(
      [
        asset({ item_id: 10, type_id: 23911 }),
        asset({
          item_id: 11,
          type_id: OXYGEN,
          quantity: 3200,
          location_id: 10,
          location_type: 'item',
          location_flag: 'SpecializedFuelBay',
        }),
        asset({
          item_id: 12,
          type_id: OXYGEN,
          quantity: 40,
          location_id: 10,
          location_type: 'item',
          location_flag: 'Cargo',
        }),
      ],
      OXYGEN
    );
    expect(stacks).toEqual([
      {
        rootId: 60003760,
        rootType: 'station',
        quantity: 3200,
        ship: { typeId: 23911, bay: 'fuel' },
      },
      {
        rootId: 60003760,
        rootType: 'station',
        quantity: 40,
        ship: { typeId: 23911, bay: 'cargo' },
      },
    ]);
  });

  it('puts fuel in a hangar container on the container place, not a ship', () => {
    const stacks = fuelStacks(
      [
        asset({
          item_id: 20,
          type_id: 3293,
          location_id: 1_000_000_000_001,
          location_type: 'other',
        }),
        asset({
          item_id: 21,
          type_id: OXYGEN,
          quantity: 70,
          location_id: 20,
          location_type: 'item',
          location_flag: 'Unlocked',
        }),
      ],
      OXYGEN
    );
    expect(stacks).toEqual([
      { rootId: 1_000_000_000_001, rootType: 'other', quantity: 70, ship: null },
    ]);
  });

  it('drops stacks whose parent is missing', () => {
    expect(
      fuelStacks(
        [asset({ item_id: 30, type_id: OXYGEN, location_id: 999, location_type: 'item' })],
        OXYGEN
      )
    ).toEqual([]);
  });
});
