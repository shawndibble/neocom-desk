import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadShipTree } from '@/sde/loadSde';
import { contractFitting, contractFittingLocation } from './contractFittingLink';

const RIFTER = 587;
const GUN = 100;
const AMMO = 700;

vi.mock('@/sde/loadSde', () => ({
  loadTypes: vi.fn(() =>
    Promise.resolve({
      587: { name: 'Rifter', groupID: 25, volume: 1 },
      100: { name: 'Gun', groupID: 55, volume: 1 },
      700: { name: 'Ammo', groupID: 83, volume: 1 },
    })
  ),
  loadGroupCategories: vi.fn(() => Promise.resolve({ 25: 6, 55: 7, 83: 8 })),
  loadFittingSlots: vi.fn(() => Promise.resolve({ 100: 'high' })),
  loadShipTree: vi.fn(() =>
    Promise.resolve({
      ships: [{ typeID: 587, stats: { highSlots: 2, medSlots: 3, lowSlots: 3, rigSlots: 3 } }],
    })
  ),
}));
vi.mock('@/features/fittings/fittingEditLink', () => ({
  fittingEditLocationFor: vi.fn(() =>
    Promise.resolve({ pathname: '/ships/fittings/edit', search: '?f=CODE' })
  ),
}));

const line = (type_id: number, quantity = 1, is_included = true) => ({
  type_id,
  quantity,
  is_included,
});

describe('contractFitting', () => {
  beforeEach(() => vi.mocked(loadShipTree).mockClear());

  it('names the Fitting after its hull and keeps loose items in cargo', async () => {
    expect(await contractFitting([line(RIFTER), line(GUN, 2), line(AMMO, 500)])).toEqual({
      name: 'Rifter',
      shipTypeId: RIFTER,
      modules: [
        { slot: 'high', slotIndex: 0, typeId: GUN, state: 'active' },
        { slot: 'high', slotIndex: 1, typeId: GUN, state: 'active' },
      ],
      drones: [],
      cargo: [{ typeId: AMMO, quantity: 500 }],
    });
  });

  it('is null when the modules outnumber the hull slots', async () => {
    expect(await contractFitting([line(RIFTER), line(GUN, 3)])).toBeNull();
    expect(await contractFittingLocation([line(RIFTER), line(GUN, 3)])).toBeNull();
  });

  it('never reads hull data for a contract with no ship on offer', async () => {
    expect(await contractFitting([line(GUN, 2), line(RIFTER, 1, false)])).toBeNull();
    expect(loadShipTree).not.toHaveBeenCalled();
  });

  it('gives the editor location of the inferred Fitting', async () => {
    expect(await contractFittingLocation([line(RIFTER), line(GUN)])).toEqual({
      pathname: '/ships/fittings/edit',
      search: '?f=CODE',
    });
  });
});
