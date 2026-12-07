import { isShipBayFlag, type EngineAsset } from '@/engine/assetTree';

export interface FuelStack {
  rootId: number;
  rootType: EngineAsset['location_type'];
  quantity: number;
  ship: { typeId: number; bay: 'fuel' | 'cargo' } | null;
}

const FUEL_BAY_FLAG = 'SpecializedFuelBay';

export function fuelStacks(assets: readonly EngineAsset[], fuelTypeId: number): FuelStack[] {
  const byItemId = new Map(assets.map((asset) => [asset.item_id, asset]));
  const stacks: FuelStack[] = [];
  for (const asset of assets) {
    if (asset.type_id !== fuelTypeId || asset.quantity <= 0) continue;
    let ship: FuelStack['ship'] = null;
    let current = asset;
    const seen = new Set<number>([asset.item_id]);
    let resolved = true;
    while (current.location_type === 'item') {
      const parent = byItemId.get(current.location_id);
      if (!parent || seen.has(parent.item_id)) {
        resolved = false;
        break;
      }
      if (ship === null && isShipBayFlag(current.location_flag)) {
        ship = {
          typeId: parent.type_id,
          bay: current.location_flag === FUEL_BAY_FLAG ? 'fuel' : 'cargo',
        };
      }
      seen.add(parent.item_id);
      current = parent;
    }
    if (!resolved) continue;
    stacks.push({
      rootId: current.location_id,
      rootType: current.location_type,
      quantity: asset.quantity,
      ship,
    });
  }
  return stacks;
}
