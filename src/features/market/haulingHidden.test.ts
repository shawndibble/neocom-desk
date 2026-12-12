import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { hideHaulingItem, restoreHaulingItem, useHaulingHidden } from './haulingHidden';
import { clearHaulingScanCache } from './haulingData';

vi.mock('./haulingData', () => ({ clearHaulingScanCache: vi.fn() }));

const reload = async () => {
  useHaulingHidden.setState({ value: [], hydrated: false });
  await useHaulingHidden.getState().hydrate();
  return useHaulingHidden.getState().value;
};

describe('hidden hauling items', () => {
  beforeEach(async () => {
    await db.settings.clear();
    useHaulingHidden.setState({ value: [], hydrated: false });
    vi.mocked(clearHaulingScanCache).mockClear();
  });

  it('keeps a hidden item across a reload and drops cached scans', async () => {
    await hideHaulingItem({ typeId: 34, name: 'Tritanium' });
    await hideHaulingItem({ typeId: 34, name: 'Tritanium' });
    expect(await reload()).toEqual([{ typeId: 34, name: 'Tritanium' }]);
    expect(clearHaulingScanCache).toHaveBeenCalled();
  });

  it('restores one item and leaves the others', async () => {
    await hideHaulingItem({ typeId: 34, name: 'Tritanium' });
    await hideHaulingItem({ typeId: 35, name: 'Pyerite' });
    await restoreHaulingItem(34);
    expect(await reload()).toEqual([{ typeId: 35, name: 'Pyerite' }]);
  });

  it('adds to the stored list when hiding before the list has loaded', async () => {
    await db.settings.put({ key: 'haulingHiddenItems', value: [{ typeId: 1, name: 'A' }] });
    await hideHaulingItem({ typeId: 2, name: 'B' });
    expect((await reload()).map((i) => i.typeId)).toEqual([1, 2]);
  });

  it('ignores stored entries it cannot read', async () => {
    await db.settings.put({
      key: 'haulingHiddenItems',
      value: [{ typeId: 34, name: 'Tritanium' }, { typeId: 'x' }, null],
    });
    expect(await reload()).toEqual([{ typeId: 34, name: 'Tritanium' }]);
  });
});
