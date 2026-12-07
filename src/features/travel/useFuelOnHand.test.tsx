import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFuelOnHand } from './useFuelOnHand';

const loadAssets = vi.fn();
vi.mock('@/features/assets/assets', () => ({ loadAllCharactersAssets: () => loadAssets() }));
vi.mock('@/features/places', () => ({
  resolvePlace: async (ref: { locationId: number }) =>
    ref.locationId === 60003760
      ? { name: 'Jita IV', systemId: 30000142 }
      : ref.locationId === 60008494
        ? { name: 'Amarr VIII', systemId: 30002187 }
        : { name: null, systemId: null },
}));

const OXYGEN = 17887;
const HYDROGEN = 17889;
const JITA = 30000142;

function row(over: Record<string, unknown>) {
  return {
    quantity: 1,
    location_id: 60003760,
    location_type: 'station',
    location_flag: 'Hangar',
    ...over,
  };
}

describe('useFuelOnHand', () => {
  beforeEach(() => loadAssets.mockReset());

  it('counts the fuel type in the start system, fuel bays included', async () => {
    loadAssets.mockResolvedValue({
      entries: [
        {
          characterId: 1,
          name: 'Tobin',
          assets: [
            row({ item_id: 1, type_id: OXYGEN, quantity: 9000 }),
            row({ item_id: 2, type_id: HYDROGEN, quantity: 5000 }),
            row({ item_id: 3, type_id: 23911 }),
            row({
              item_id: 4,
              type_id: OXYGEN,
              quantity: 3200,
              location_id: 3,
              location_type: 'item',
              location_flag: 'SpecializedFuelBay',
            }),
            row({ item_id: 5, type_id: OXYGEN, quantity: 800, location_id: 60008494 }),
          ],
        },
      ],
      skipped: [],
    });
    const { result } = renderHook(() => useFuelOnHand(OXYGEN, JITA));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const data = result.current.data;
    expect(data?.total).toBe(12200);
    expect(data?.holdings.map((h) => [h.name, h.quantity, h.ship?.bay ?? null])).toEqual([
      ['Jita IV', 9000, null],
      ['Jita IV', 3200, 'fuel'],
    ]);
    expect(data?.holdings[1].ship).toMatchObject({ typeId: 23911, characterName: 'Tobin' });
  });

  it('reports unreadable assets as null', async () => {
    loadAssets.mockResolvedValue({ entries: [], skipped: [{ characterId: 1, name: 'Tobin' }] });
    const { result } = renderHook(() => useFuelOnHand(OXYGEN, JITA));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toBeNull();
  });
});
