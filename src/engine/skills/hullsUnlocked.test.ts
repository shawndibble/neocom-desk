import { describe, expect, it } from 'vitest';
import type { ShipTreeShip } from '@/sde/types';
import { hullsUnlockedBy } from './hullsUnlocked';

const ship = (name: string, required: [number, number][]): ShipTreeShip =>
  ({
    typeID: 1,
    name,
    required: required.map(([skillTypeID, level]) => ({ skillTypeID, level })),
  }) as ShipTreeShip;

const MARAUDERS = 100;
const BATTLESHIP = 200;
const ships = [
  ship('Paladin', [
    [MARAUDERS, 1],
    [BATTLESHIP, 5],
  ]),
  ship('Golem', [
    [MARAUDERS, 1],
    [BATTLESHIP, 5],
  ]),
  ship('Vargur', [
    [MARAUDERS, 1],
    [BATTLESHIP, 4],
  ]),
  ship('Armageddon', [[BATTLESHIP, 1]]),
];

describe('hullsUnlockedBy', () => {
  it('lists hulls whose last missing requirement is the finished level, sorted by name', () => {
    const trained = new Map([[BATTLESHIP, 5]]);
    expect(hullsUnlockedBy(ships, MARAUDERS, 1, trained)).toEqual(['Golem', 'Paladin', 'Vargur']);
  });

  it('omits hulls that still need another skill', () => {
    const trained = new Map([[BATTLESHIP, 4]]);
    expect(hullsUnlockedBy(ships, MARAUDERS, 1, trained)).toEqual(['Vargur']);
  });

  it('is empty when the finished level is not the one a hull requires', () => {
    const trained = new Map([[BATTLESHIP, 5]]);
    expect(hullsUnlockedBy(ships, MARAUDERS, 2, trained)).toEqual([]);
    expect(hullsUnlockedBy(ships, 999, 1, trained)).toEqual([]);
  });
});
