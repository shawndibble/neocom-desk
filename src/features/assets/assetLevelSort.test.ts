import { describe, expect, it } from 'vitest';
import type { DataTableSort } from '@/components/ui';
import type { AssetTreeBayNode, AssetTreeItemNode, AssetTreeNode } from '@/engine/assetTree';
import {
  buildLevelSections,
  sortLevelNodes,
  splitLevelNodes,
  type LevelSectionOptions,
} from './assetLevelSort';

function item(id: number, quantity: number): AssetTreeItemNode {
  return {
    kind: 'item',
    asset: { item_id: id, type_id: id, quantity } as AssetTreeItemNode['asset'],
  };
}
const ship = { kind: 'ship', children: [] } as unknown as AssetTreeNode;
const bay = { kind: 'bay', children: [] } as unknown as AssetTreeNode;

const figures = {
  name: (n: AssetTreeItemNode) => `n${n.asset.item_id}`,
  quantity: (n: AssetTreeItemNode) => n.asset.quantity,
  volume: (n: AssetTreeItemNode) => (n.asset.item_id === 3 ? undefined : n.asset.item_id),
  value: (n: AssetTreeItemNode) => 100 - n.asset.item_id,
};

describe('splitLevelNodes', () => {
  it('puts bays, ships and containers apart from items, keeping order', () => {
    const a = item(1, 1);
    const b = item(2, 1);
    const { bays, containers, items } = splitLevelNodes([a, ship, b, bay]);
    expect(bays).toEqual([bay]);
    expect(containers).toEqual([ship]);
    expect(items).toEqual([a, b]);
  });
});

describe('sortLevelNodes', () => {
  const items = [item(1, 5), item(2, 50), item(3, 9)];
  const ids = (sort: DataTableSort | null) =>
    sortLevelNodes(items, sort, figures).map((n) => n.asset.item_id);

  it('keeps the incoming order without a sort', () => expect(ids(null)).toEqual([1, 2, 3]));
  it('sorts by quantity', () => {
    expect(ids({ columnId: 'quantity', direction: 'desc' })).toEqual([2, 3, 1]);
  });
  it('sorts by value', () => {
    expect(ids({ columnId: 'value', direction: 'asc' })).toEqual([3, 2, 1]);
  });
  it('sinks a missing volume to the end either way', () => {
    expect(ids({ columnId: 'volume', direction: 'asc' })).toEqual([1, 2, 3]);
    expect(ids({ columnId: 'volume', direction: 'desc' })).toEqual([2, 1, 3]);
  });
  it('sorts by name', () => {
    expect(ids({ columnId: 'name', direction: 'desc' })).toEqual([3, 2, 1]);
  });
});

describe('buildLevelSections', () => {
  const bay = (name: 'cargoHold' | 'droneBay', children: AssetTreeItemNode[]) =>
    ({ kind: 'bay', bay: name, children }) as unknown as AssetTreeBayNode;
  const options = (shipLevel: boolean): LevelSectionOptions => ({
    shipLevel,
    sortContainers: (nodes) => nodes,
    sortItems: (nodes) => [...nodes].sort((a, b) => b.asset.quantity - a.asset.quantity),
    bayLabel: (b) => `bay ${b.bay}`,
    shipsAndContainersLabel: 'Ships and containers',
    itemsLabel: 'Items',
  });
  const quantities = (section: { nodes: AssetTreeNode[] }) =>
    section.nodes.map((n) => (n.kind === 'item' ? n.asset.quantity : null));

  it('gives a ship one headed section per bay, sorting inside each', () => {
    const sections = buildLevelSections(
      [bay('cargoHold', [item(1, 5), item(2, 9)]), bay('droneBay', [item(3, 1)])],
      options(true)
    );
    expect(sections.map((s) => s.label)).toEqual(['bay cargoHold', 'bay droneBay']);
    expect(quantities(sections[0])).toEqual([9, 5]);
  });

  it('trails loose ship contents under Items', () => {
    const sections = buildLevelSections(
      [bay('cargoHold', [item(1, 5)]), item(9, 2)],
      options(true)
    );
    expect(sections.map((s) => s.label)).toEqual(['bay cargoHold', 'Items']);
  });

  it('keeps the station layout when the level is not a ship', () => {
    const mixed = buildLevelSections([bay('cargoHold', [item(1, 5)]), item(9, 2)], options(false));
    expect(mixed.map((s) => s.label)).toEqual(['Ships and containers', 'Items']);
    const onlyItems = buildLevelSections([item(9, 2)], options(false));
    expect(onlyItems.map((s) => s.label)).toEqual([null, null]);
  });
});
