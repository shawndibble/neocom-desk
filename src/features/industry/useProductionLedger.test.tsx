import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type ProductionRunRecord } from '@/db';
import { loadInventionRuns, loadProductionRuns, useProductionLedger } from './useProductionLedger';

describe('loading runs by kind', () => {
  beforeEach(async () => {
    await db.productionRuns.clear();
  });

  it("reads a Character's Production Runs and Invention Runs apart", async () => {
    const run = (id: string, extra: Partial<ProductionRunRecord> = {}) =>
      ({
        id,
        characterId: 1,
        buildPlanId: 'p',
        productTypeID: 1,
        quantity: 1,
        totalCost: 1,
        loggedAt: 0,
        updatedAt: 0,
        ...extra,
      }) as ProductionRunRecord;
    await db.productionRuns.bulkAdd([
      run('made'),
      run('invented', { invention: { attempts: 2 } as ProductionRunRecord['invention'] }),
      run('theirs', { characterId: 2 }),
    ]);
    expect((await loadProductionRuns(1)).map((r) => r.id)).toEqual(['made']);
    expect((await loadInventionRuns(1)).map((r) => r.id)).toEqual(['invented']);
  });
});

describe('useProductionLedger', () => {
  it('returns identity-stable empties before Dexie answers', () => {
    const { result, rerender } = renderHook(() => useProductionLedger(1, { byPlanId: 'p' }));
    const first = result.current;
    rerender();
    expect(result.current.runs).toBe(first.runs);
    expect(result.current.saleLinks).toBe(first.saleLinks);
    expect(result.current.orderWatches).toBe(first.orderWatches);
    expect(result.current.losses).toBe(first.losses);
    expect(first.runs).toEqual([]);
  });
});
