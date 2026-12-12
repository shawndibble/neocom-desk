import { describe, expect, it, vi } from 'vitest';
import { openOrderRow } from './__fixtures__/openOrderRow';
import { loadStructureCompetition } from './orderCompetition';
import { readStationBook } from './useWorkThrough';
import { clickTimePrice } from './workThrough';

vi.mock('./orderCompetition', () => ({
  loadRegionCompetition: vi.fn(),
  loadStructureCompetition: vi.fn(),
}));

describe('readStationBook', () => {
  it('prices a structure order only against orders of its own item', async () => {
    const structure = 1_035_466_617_946;
    const order = (orderId: number, typeId: number, price: number) => ({
      orderId,
      typeId,
      price,
      locationId: structure,
      systemId: 0,
      volumeRemain: 1,
      isBuyOrder: false,
    });
    vi.mocked(loadStructureCompetition).mockResolvedValue({
      competitors: [order(1, 34, 6), order(2, 34, 5.5), order(3, 35, 1)],
      truncated: false,
    });
    const row = openOrderRow({ orderId: 1, typeId: 34, price: 6, locationId: structure });

    const book = await readStationBook(row);

    expect(book?.map((o) => o.orderId)).toEqual([1, 2]);
    expect(clickTimePrice(row, book ?? [], new Set([1]))).toEqual({ kind: 'price', price: 5.49 });
  });
});
