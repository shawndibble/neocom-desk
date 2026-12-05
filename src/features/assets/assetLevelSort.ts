import { sortRowsBy } from '@/components/ui/dataTableSort';
import type { DataTableSort } from '@/components/ui/dataTableTypes';
import type { AssetTreeBayNode, AssetTreeItemNode, AssetTreeNode } from '@/engine/assetTree';
import { assetNodeSegment } from '@/engine/assetPath';

export type LevelSortColumn = 'name' | 'quantity' | 'volume' | 'value';

export type OpenableNode = Exclude<AssetTreeNode, AssetTreeItemNode | AssetTreeBayNode>;

export function splitLevelNodes(children: readonly AssetTreeNode[]): {
  bays: AssetTreeBayNode[];
  containers: OpenableNode[];
  items: AssetTreeItemNode[];
} {
  const bays: AssetTreeBayNode[] = [];
  const containers: OpenableNode[] = [];
  const items: AssetTreeItemNode[] = [];
  for (const node of children) {
    if (node.kind === 'bay') bays.push(node);
    else if (node.kind === 'item') items.push(node);
    else containers.push(node);
  }
  return { bays, containers, items };
}

export interface LevelFigures<N> {
  name: (node: N) => string;
  quantity: (node: N) => number;
  volume: (node: N) => number | undefined;
  value: (node: N) => number;
}

export function sortLevelNodes<N>(
  nodes: readonly N[],
  sort: DataTableSort | null,
  figures: LevelFigures<N>
): N[] {
  if (sort === null) return [...nodes];
  const column = sort.columnId as LevelSortColumn;
  return sortRowsBy(nodes, (node) => figures[column](node), sort.direction);
}

export interface LevelSection {
  key: string;
  label: string | null;
  nodes: AssetTreeNode[];
}

export interface LevelSectionOptions {
  shipLevel: boolean;
  sortContainers: (nodes: OpenableNode[]) => OpenableNode[];
  sortItems: (nodes: AssetTreeItemNode[]) => AssetTreeItemNode[];
  bayLabel: (bay: AssetTreeBayNode) => string;
  shipsAndContainersLabel: string;
  itemsLabel: string;
}

export function buildLevelSections(
  children: readonly AssetTreeNode[],
  options: LevelSectionOptions
): LevelSection[] {
  const { bays, containers, items } = splitLevelNodes(children);
  const sortedContainers = options.sortContainers(containers);
  const sortedItems = options.sortItems(items);
  if (options.shipLevel && bays.length > 0) {
    const baySections = bays.map((bay) => {
      const inBay = splitLevelNodes(bay.children);
      return {
        key: `h:${assetNodeSegment(bay)}`,
        label: options.bayLabel(bay),
        nodes: [...options.sortContainers(inBay.containers), ...options.sortItems(inBay.items)],
      };
    });
    return [
      ...baySections,
      {
        key: 'h:items',
        label: options.itemsLabel,
        nodes: [...sortedContainers, ...sortedItems],
      },
    ].filter((section) => section.nodes.length > 0);
  }
  const openable = [...bays, ...sortedContainers];
  const both = openable.length > 0 && sortedItems.length > 0;
  return [
    {
      key: 'h:containers',
      label: both ? options.shipsAndContainersLabel : null,
      nodes: openable,
    },
    { key: 'h:items', label: both ? options.itemsLabel : null, nodes: sortedItems },
  ];
}
