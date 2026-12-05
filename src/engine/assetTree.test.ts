import { describe, it, expect } from 'vitest';
import {
  buildAssetGroups,
  buildAssetTree,
  compareStations,
  collectItemIds,
  collectStationItemIds,
  totalEstimatedValue,
  bayKey,
  holdDisplayName,
  type AssetTreeBayNode,
  type AssetTreeContainerNode,
  type AssetTreeNode,
  type AssetTreeStation,
  type EngineAsset,
  type StationSortContext,
} from './assetTree';
import type { JumpsAwayResult } from './clone/jumpsAway';

const asset = (overrides: Partial<EngineAsset> & Pick<EngineAsset, 'item_id'>): EngineAsset => ({
  type_id: 34,
  quantity: 1,
  location_id: 60003760,
  location_type: 'station',
  location_flag: 'Hangar',
  ...overrides,
});

describe('buildAssetTree', () => {
  it('returns nothing for an empty asset list', () => {
    expect(buildAssetTree([])).toEqual([]);
  });

  it('groups a flat hangar item under its station', () => {
    const tree = buildAssetTree([asset({ item_id: 1, quantity: 500, type_id: 34 })]);

    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({
      locationId: 60003760,
      locationType: 'station',
      itemCount: 500,
    });
    expect(tree[0].children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 1 }) },
    ]);
  });

  it('prices a leaf item from the supplied price map, treating an unpriced type as worthless', () => {
    const priced = buildAssetTree(
      [asset({ item_id: 1, quantity: 10, type_id: 34 })],
      new Map([[34, 5]])
    );
    expect(priced[0].estimatedValue).toBe(50);

    const unpriced = buildAssetTree([asset({ item_id: 1, quantity: 10, type_id: 34 })]);
    expect(unpriced[0].estimatedValue).toBe(0);
  });

  it("values a blueprint copy per item, never at its original's type price", () => {
    const prices = new Map([[999, 2_000_000_000]]);
    const assets = [
      asset({ item_id: 1, type_id: 999, is_blueprint_copy: true }),
      asset({ item_id: 2, type_id: 999, is_blueprint_copy: true }),
      asset({ item_id: 3, type_id: 999 }),
    ];
    const tree = buildAssetTree(assets, prices, new Map([[1, 5_000_000]]));
    expect(tree[0].estimatedValue).toBe(2_005_000_000);
  });

  it('values any item carrying its own value at that, not at its type price (an abyssal estimate)', () => {
    const prices = new Map([[47832, 1_000]]);
    const assets = [
      asset({ item_id: 1, type_id: 47832 }),
      asset({ item_id: 2, type_id: 34, quantity: 10 }),
    ];
    const tree = buildAssetTree(assets, new Map([...prices, [34, 5]]), new Map([[1, 90_000_000]]));
    expect(tree[0].estimatedValue).toBe(90_000_050);
  });

  it('classifies a singleton with Cargo/DroneBay/fitting-slot children as a ship, bucketed into named bays', () => {
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_id: 60003760, location_flag: 'Hangar' }),
      asset({
        item_id: 11,
        type_id: 34,
        quantity: 50,
        location_id: 10,
        location_type: 'item',
        location_flag: 'Cargo',
      }),
      asset({
        item_id: 12,
        type_id: 35,
        quantity: 3,
        location_id: 10,
        location_type: 'item',
        location_flag: 'DroneBay',
      }),
      asset({
        item_id: 13,
        type_id: 2454,
        location_id: 10,
        location_type: 'item',
        location_flag: 'HiSlot0',
      }),
    ]);

    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(ship.kind).toBe('ship');
    expect(ship.asset.item_id).toBe(10);
    expect(ship.children).toHaveLength(3);
    expect(ship.children.map((c) => (c as { bay?: string }).bay).sort()).toEqual([
      'cargoHold',
      'droneBay',
      'fitting',
    ]);
    expect(ship.itemCount).toBe(50 + 3 + 1);
  });

  it('gives each specialized hold its own bay, ordered cargo, holds, fitting, drones', () => {
    const child = (item_id: number, location_flag: string) =>
      asset({ item_id, type_id: 34, location_id: 10, location_type: 'item', location_flag });
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_flag: 'Hangar' }),
      child(11, 'DroneBay'),
      child(12, 'HiSlot0'),
      child(13, 'SpecializedOreHold'),
      child(14, 'Cargo'),
      child(15, 'FleetHangar'),
      child(16, 'SpecializedOreHold'),
      child(17, 'FighterTube0'),
      child(18, 'FighterTube1'),
    ]);
    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(ship.kind).toBe('ship');
    expect(ship.children.map((c) => (c.kind === 'bay' ? bayKey(c) : c.kind))).toEqual([
      'cargoHold',
      'FighterTube',
      'FleetHangar',
      'SpecializedOreHold',
      'fitting',
      'droneBay',
    ]);
    const ore = ship.children[3] as AssetTreeBayNode;
    expect(ore.children).toHaveLength(2);
  });

  it('treats a singleton holding only a specialized hold as a ship', () => {
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_flag: 'Hangar' }),
      asset({
        item_id: 11,
        type_id: 34,
        location_id: 10,
        location_type: 'item',
        location_flag: 'SpecializedOreHold',
      }),
    ]);
    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(ship.kind).toBe('ship');
    expect(ship.children[0]).toMatchObject({ bay: 'specialHold', hold: 'SpecializedOreHold' });
  });

  it.each([
    ['SpecializedPlanetaryCommoditiesHold', 'Planetary Commodities Hold'],
    ['FrigateEscapeBay', 'Frigate Escape Bay'],
  ])('names an unlisted hold %s from its flag', (flag, name) => {
    expect(holdDisplayName(flag)).toBe(name);
  });

  it('omits empty bays — a ship with only cargo shows no drone/fitting sub-nodes', () => {
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_flag: 'Hangar' }),
      asset({
        item_id: 11,
        type_id: 34,
        quantity: 1,
        location_id: 10,
        location_type: 'item',
        location_flag: 'Cargo',
      }),
    ]);
    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(ship.children).toHaveLength(1);
    expect((ship.children[0] as { bay?: string }).bay).toBe('cargoHold');
  });

  it('classifies a singleton with no ship-bay-flagged children as a plain container, without bay bucketing', () => {
    const tree = buildAssetTree([
      asset({ item_id: 20, type_id: 17364, location_flag: 'Hangar' }),
      asset({
        item_id: 21,
        type_id: 34,
        quantity: 7,
        location_id: 20,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
    ]);
    const container = tree[0].children[0] as AssetTreeContainerNode;
    expect(container.kind).toBe('container');
    expect(container.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 21 }) },
    ]);
  });

  it('nests containers to arbitrary depth', () => {
    const tree = buildAssetTree([
      asset({ item_id: 1, type_id: 17364, location_flag: 'Hangar' }),
      asset({
        item_id: 2,
        type_id: 17364,
        location_id: 1,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
      asset({
        item_id: 3,
        type_id: 34,
        quantity: 9,
        location_id: 2,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
    ]);
    const outer = tree[0].children[0] as AssetTreeContainerNode;
    const inner = outer.children[0] as AssetTreeContainerNode;
    expect(inner.kind).toBe('container');
    expect(inner.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 3 }) },
    ]);
    expect(outer.itemCount).toBe(10);
  });

  it('leaves an unrecognized flag under a ship as a direct child rather than dropping it', () => {
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_flag: 'Hangar' }),
      asset({
        item_id: 11,
        type_id: 34,
        quantity: 1,
        location_id: 10,
        location_type: 'item',
        location_flag: 'Cargo',
      }),
      asset({
        item_id: 12,
        type_id: 35,
        quantity: 1,
        location_id: 10,
        location_type: 'item',
        location_flag: 'Wardrobe',
      }),
    ]);
    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(ship.children).toHaveLength(2);
    expect(ship.children.some((c) => c.kind === 'item' && c.asset.item_id === 12)).toBe(true);
  });

  it("a station's badge includes a nested ship's own hull, not just the ship's contents", () => {
    const tree = buildAssetTree(
      [
        asset({ item_id: 10, type_id: 650, location_flag: 'Hangar' }),
        asset({
          item_id: 11,
          type_id: 34,
          quantity: 1,
          location_id: 10,
          location_type: 'item',
          location_flag: 'Cargo',
        }),
      ],
      new Map([
        [650, 1000],
        [34, 1],
      ])
    );
    expect(tree[0].estimatedValue).toBe(1001);
  });

  it('conserves total quantity: the sum of every station badge equals the sum across the flat input', () => {
    const assets = [
      asset({ item_id: 1, type_id: 34, quantity: 500, location_id: 60003760 }),
      asset({ item_id: 2, type_id: 650, quantity: 1, location_id: 60003760 }),
      asset({
        item_id: 3,
        type_id: 34,
        quantity: 20,
        location_id: 2,
        location_type: 'item',
        location_flag: 'Cargo',
      }),
      asset({ item_id: 4, type_id: 17364, quantity: 1, location_id: 60003760 }),
      asset({
        item_id: 5,
        type_id: 35,
        quantity: 4,
        location_id: 4,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
      asset({
        item_id: 6,
        type_id: 35,
        quantity: 12,
        location_id: 1000000000001,
        location_type: 'other',
      }),
    ];
    const totalQuantity = assets.reduce((sum, a) => sum + a.quantity, 0);
    const tree = buildAssetTree(assets);
    const grandTotal = tree.reduce((sum, station) => sum + station.itemCount, 0);
    expect(grandTotal).toBe(totalQuantity);
  });

  it("conserves total quantity when a structure's ships are listed after their cargo", () => {
    const structureId = 1_040_000_000_001;
    const indices = [1, 2, 3, 4, 5];
    const cargo = indices.map((n) =>
      asset({
        item_id: 9000 + n,
        type_id: 34,
        quantity: 100,
        location_id: 2000 + n,
        location_type: 'item',
        location_flag: 'Cargo',
      })
    );
    const ships = indices.map((n) =>
      asset({
        item_id: 2000 + n,
        type_id: 17364,
        location_id: structureId,
        location_type: 'item',
      })
    );
    const assets = [...cargo, ...ships];

    const tree = buildAssetTree(assets);

    const totalQuantity = assets.reduce((sum, a) => sum + a.quantity, 0);
    expect(tree.reduce((sum, station) => sum + station.itemCount, 0)).toBe(totalQuantity);
    expect(tree.map((station) => station.locationId)).toEqual([structureId]);
  });

  it('cuts a reachable cycle instead of recursing forever', () => {
    const assets = [
      asset({
        item_id: 1,
        type_id: 17364,
        location_id: 999999999,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
      asset({
        item_id: 2,
        type_id: 17364,
        location_id: 1,
        location_type: 'item',
        location_flag: 'Unlocked',
      }),
    ];
    (assets[0] as { location_id: number }).location_id = 2;

    let tree: ReturnType<typeof buildAssetTree> = [];
    expect(() => {
      tree = buildAssetTree(assets);
    }).not.toThrow();

    expect(tree).toHaveLength(1);
    const outer = tree[0].children[0] as AssetTreeContainerNode;
    expect(outer.kind).toBe('container');
    const inner = outer.children[0] as AssetTreeContainerNode;
    expect(inner.kind).toBe('container');
    expect(inner.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: outer.asset.item_id }) },
    ]);
  });
});

describe('collectItemIds', () => {
  it('returns a single-item leaf as its own id', () => {
    const tree = buildAssetTree([asset({ item_id: 1, quantity: 500, type_id: 34 })]);
    const item = tree[0].children[0];
    expect(collectItemIds(item)).toEqual([1]);
  });

  it('recurses through bay/ship/container nesting to collect every descendant leaf', () => {
    const tree = buildAssetTree([
      asset({ item_id: 10, type_id: 650, location_id: 60003760, location_flag: 'Hangar' }),
      asset({
        item_id: 11,
        type_id: 34,
        quantity: 50,
        location_id: 10,
        location_type: 'item',
        location_flag: 'Cargo',
      }),
      asset({
        item_id: 12,
        type_id: 35,
        quantity: 3,
        location_id: 10,
        location_type: 'item',
        location_flag: 'DroneBay',
      }),
      asset({
        item_id: 13,
        type_id: 2454,
        location_id: 10,
        location_type: 'item',
        location_flag: 'HiSlot0',
      }),
    ]);

    const ship = tree[0].children[0] as AssetTreeContainerNode;
    expect(collectItemIds(ship).sort()).toEqual([11, 12, 13]);
  });
});

describe('collectStationItemIds', () => {
  it('collects every descendant leaf across all of a station’s top-level children', () => {
    const tree = buildAssetTree([
      asset({ item_id: 1, quantity: 1, type_id: 34, location_id: 60003760 }),
      asset({ item_id: 2, quantity: 1, type_id: 35, location_id: 60003760 }),
    ]);

    expect(collectStationItemIds(tree[0]).sort()).toEqual([1, 2]);
  });

  it('returns an empty list for an empty station', () => {
    const station: AssetTreeStation = {
      locationId: 1,
      locationType: 'station',
      children: [],
      itemCount: 0,
      estimatedValue: 0,
    };
    expect(collectStationItemIds(station)).toEqual([]);
  });
});

describe('totalEstimatedValue', () => {
  const station = (
    overrides: Partial<AssetTreeStation> & Pick<AssetTreeStation, 'locationId'>
  ): AssetTreeStation => ({
    locationType: 'station' as const,
    children: [],
    itemCount: 0,
    estimatedValue: 0,
    ...overrides,
  });

  it('returns 0 for no stations', () => {
    expect(totalEstimatedValue([])).toBe(0);
  });

  it('sums each top-level station value once, without re-descending into children', () => {
    const stations = [
      station({ locationId: 1, estimatedValue: 100 }),
      station({ locationId: 2, estimatedValue: 5_000 }),
    ];
    expect(totalEstimatedValue(stations)).toBe(5_100);
  });

  it('treats a station with no priced assets as contributing 0, not NaN', () => {
    const stations = [station({ locationId: 1, estimatedValue: 0 })];
    expect(totalEstimatedValue(stations)).toBe(0);
  });
});

describe('compareStations', () => {
  const station = (
    overrides: Partial<AssetTreeStation> & Pick<AssetTreeStation, 'locationId'>
  ) => ({
    locationType: 'station' as const,
    children: [],
    itemCount: 0,
    estimatedValue: 0,
    ...overrides,
  });

  const labels = new Map<number, string>();
  const jumps = new Map<number, JumpsAwayResult>();
  const pinned = new Set<number>();

  function makeContext(): StationSortContext {
    return {
      labelFor: (s) => labels.get(s.locationId) ?? String(s.locationId),
      pinnedFor: (s) => pinned.has(s.locationId),
      jumpsAwayFor: (s) => jumps.get(s.locationId),
    };
  }

  function reset() {
    labels.clear();
    jumps.clear();
    pinned.clear();
  }

  it('sorts by name ascending', () => {
    reset();
    labels.set(1, 'Jita IV - Moon 4');
    labels.set(2, 'Amarr VIII');
    const stations = [station({ locationId: 1 }), station({ locationId: 2 })];
    const sorted = [...stations].sort((a, b) => compareStations(a, b, 'name', makeContext()));
    expect(sorted.map((s) => s.locationId)).toEqual([2, 1]);
  });

  it('sorts by estimated value, highest first', () => {
    reset();
    const stations = [
      station({ locationId: 1, estimatedValue: 100 }),
      station({ locationId: 2, estimatedValue: 5_000 }),
    ];
    const sorted = [...stations].sort((a, b) => compareStations(a, b, 'value', makeContext()));
    expect(sorted.map((s) => s.locationId)).toEqual([2, 1]);
  });

  it('sorts by item count, highest first', () => {
    reset();
    const stations = [
      station({ locationId: 1, itemCount: 3 }),
      station({ locationId: 2, itemCount: 40 }),
    ];
    const sorted = [...stations].sort((a, b) => compareStations(a, b, 'itemCount', makeContext()));
    expect(sorted.map((s) => s.locationId)).toEqual([2, 1]);
  });

  it('sorts by jumps-away ascending, with unknown distances sorted last', () => {
    reset();
    jumps.set(1, { kind: 'unknown', reason: 'noRoute' });
    jumps.set(2, { kind: 'known', jumps: 5 });
    jumps.set(3, { kind: 'known', jumps: 1 });
    const stations = [
      station({ locationId: 1 }),
      station({ locationId: 2 }),
      station({ locationId: 3 }),
    ];
    const sorted = [...stations].sort((a, b) => compareStations(a, b, 'jumpsAway', makeContext()));
    expect(sorted.map((s) => s.locationId)).toEqual([3, 2, 1]);
  });

  it('treats a missing jumps-away lookup the same as unknown', () => {
    reset();
    jumps.set(2, { kind: 'known', jumps: 2 });
    const stations = [station({ locationId: 1 }), station({ locationId: 2 })];
    const sorted = [...stations].sort((a, b) => compareStations(a, b, 'jumpsAway', makeContext()));
    expect(sorted.map((s) => s.locationId)).toEqual([2, 1]);
  });

  it.each(['name', 'value', 'itemCount', 'jumpsAway'] as const)(
    "keeps a pinned station first regardless of the %s field, even if it loses that field's comparison",
    (field) => {
      reset();
      pinned.add(1);
      labels.set(1, 'Zzz Unpinned-losing station');
      labels.set(2, 'Aaa');
      jumps.set(1, { kind: 'known', jumps: 99 });
      jumps.set(2, { kind: 'known', jumps: 1 });
      const stations = [
        station({ locationId: 1, estimatedValue: 1, itemCount: 1 }),
        station({ locationId: 2, estimatedValue: 9_999, itemCount: 9_999 }),
      ];
      const sorted = [...stations].sort((a, b) => compareStations(a, b, field, makeContext()));
      expect(sorted.map((s) => s.locationId)).toEqual([1, 2]);
    }
  );
});

describe('buildAssetGroups', () => {
  type Division = 1 | 2 | 3 | 'other';
  const DIVISIONS: readonly Division[] = [1, 2, 3, 'other'];
  const ALWAYS: ReadonlySet<Division> = new Set([1, 2, 3]);
  const flagAsset = (
    overrides: Partial<EngineAsset> & Pick<EngineAsset, 'item_id'>
  ): EngineAsset => ({
    type_id: 34,
    quantity: 1,
    location_id: 60003760,
    location_type: 'other',
    location_flag: 'CorpSAG1',
    ...overrides,
  });
  const groupIdFor = (a: EngineAsset): Division => {
    const match = /^CorpSAG([1-3])$/.exec(a.location_flag);
    return match ? (Number(match[1]) as Division) : 'other';
  };

  it('always includes every division, even empty, in fixed order', () => {
    const groups = buildAssetGroups([], DIVISIONS, ALWAYS, groupIdFor);
    expect(groups.map((g) => g.id)).toEqual([1, 2, 3]);
    expect(groups.every((g) => g.children.length === 0)).toBe(true);
  });

  it('sorts roots into the division their location_flag names', () => {
    const groups = buildAssetGroups(
      [
        flagAsset({ item_id: 1, location_flag: 'CorpSAG2' }),
        flagAsset({ item_id: 2, location_flag: 'CorpSAG1' }),
      ],
      DIVISIONS,
      ALWAYS,
      groupIdFor
    );
    expect(groups.find((g) => g.id === 1)?.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 2 }) },
    ]);
    expect(groups.find((g) => g.id === 2)?.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 1 }) },
    ]);
  });

  it('adds a non-always-included id only when it holds something, after the fixed set', () => {
    const empty = buildAssetGroups(
      [flagAsset({ item_id: 1, location_flag: 'CorpSAG1' })],
      DIVISIONS,
      ALWAYS,
      groupIdFor
    );
    expect(empty.map((g) => g.id)).toEqual([1, 2, 3]);

    const withOther = buildAssetGroups(
      [
        flagAsset({ item_id: 1, location_flag: 'CorpSAG1' }),
        flagAsset({ item_id: 2, location_flag: 'SomeFutureFlag' }),
      ],
      DIVISIONS,
      ALWAYS,
      groupIdFor
    );
    expect(withOther.map((g) => g.id)).toEqual([1, 2, 3, 'other']);
  });

  it('recurses into a container root the same way a station does, nesting its contents rather than flag-bucketing them separately', () => {
    const groups = buildAssetGroups(
      [
        flagAsset({ item_id: 10, type_id: 650, location_flag: 'CorpSAG1' }),
        flagAsset({
          item_id: 11,
          quantity: 50,
          location_id: 10,
          location_type: 'item',
          location_flag: 'Unlocked',
        }),
      ],
      DIVISIONS,
      ALWAYS,
      groupIdFor
    );
    const division1 = groups.find((g) => g.id === 1);
    expect(division1?.children).toEqual([
      expect.objectContaining({
        kind: 'container',
        children: [{ kind: 'item', asset: expect.objectContaining({ item_id: 11 }) }],
      }),
    ]);
    expect(division1?.itemCount).toBe(51);
  });

  function collectAllItemIds(node: AssetTreeNode): number[] {
    if (node.kind === 'bay') return node.children.flatMap(collectAllItemIds);
    if (node.kind === 'item') return [node.asset.item_id];
    return [node.asset.item_id, ...node.children.flatMap(collectAllItemIds)];
  }

  it('rescues an orphan whose parent has no row in this fetch, rather than dropping it', () => {
    const groups = buildAssetGroups(
      [flagAsset({ item_id: 4, location_id: 3, location_type: 'item', location_flag: 'CorpSAG2' })],
      DIVISIONS,
      ALWAYS,
      groupIdFor
    );
    expect(groups.find((g) => g.id === 2)?.children).toEqual([
      { kind: 'item', asset: expect.objectContaining({ item_id: 4 }) },
    ]);
  });

  it('never drops an asset: every input item_id is reachable from exactly one group', () => {
    const assets = [
      flagAsset({ item_id: 1, location_flag: 'CorpSAG1' }),
      flagAsset({ item_id: 2, location_flag: 'CorpSAG2' }),
      flagAsset({ item_id: 3, type_id: 650, location_flag: 'CorpSAG3' }),
      flagAsset({ item_id: 4, location_id: 3, location_type: 'item', location_flag: 'Unlocked' }),
      flagAsset({ item_id: 5, location_flag: 'SomeFutureFlag' }),
      flagAsset({ item_id: 6, location_id: 999, location_type: 'item', location_flag: 'CorpSAG1' }),
    ];
    const groups = buildAssetGroups(assets, DIVISIONS, ALWAYS, groupIdFor);
    const reachable = groups.flatMap((g) => g.children.flatMap(collectAllItemIds));
    expect(new Set(reachable)).toEqual(new Set(assets.map((a) => a.item_id)));
    expect(reachable).toHaveLength(assets.length);
  });

  it('promotes an isolated cycle rather than dropping its members', () => {
    const assets = [
      flagAsset({ item_id: 7, location_id: 8, location_type: 'item', location_flag: 'CorpSAG2' }),
      flagAsset({ item_id: 8, location_id: 7, location_type: 'item', location_flag: 'CorpSAG2' }),
    ];
    const groups = buildAssetGroups(assets, DIVISIONS, ALWAYS, groupIdFor);
    const reachable = new Set(groups.flatMap((g) => g.children.flatMap(collectAllItemIds)));
    expect(reachable).toEqual(new Set([7, 8]));
  });
});
