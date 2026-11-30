import { PLEX_TYPE_ID } from '@/engine/contracts/contractOffers';
import { buildAssetTree, type EngineAsset } from '@/engine/assetTree';

export type AssetLocationKind = 'station' | 'structure' | 'space' | 'other';

export interface AssetLocationValue {
  id: number;
  kind: AssetLocationKind;
  value: number;
}

export const ASSET_LOCATIONS_KEPT = 24;

const KIND_BY_TYPE: Readonly<Record<EngineAsset['location_type'], AssetLocationKind>> = {
  station: 'station',
  other: 'structure',
  item: 'structure',
  solar_system: 'space',
};

export function assetValueByLocation(
  assets: readonly EngineAsset[],
  priceByTypeId: ReadonlyMap<number, number>,
  itemValueByItemId?: ReadonlyMap<number, number>
): AssetLocationValue[] {
  const stations = buildAssetTree(
    assets.filter((asset) => asset.type_id !== PLEX_TYPE_ID),
    priceByTypeId,
    itemValueByItemId
  );
  const byKey = new Map<string, AssetLocationValue>();
  for (const station of stations) {
    const kind = KIND_BY_TYPE[station.locationType];
    const key = `${kind}:${station.locationId}`;
    const held = byKey.get(key);
    if (held) held.value += station.estimatedValue;
    else byKey.set(key, { id: station.locationId, kind, value: station.estimatedValue });
  }
  const ranked = [...byKey.values()]
    .map((row) => ({ ...row, value: Math.round(row.value) }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.id - b.id);
  if (ranked.length <= ASSET_LOCATIONS_KEPT) return ranked;
  const kept = ranked.slice(0, ASSET_LOCATIONS_KEPT - 1);
  const rest = ranked.slice(ASSET_LOCATIONS_KEPT - 1).reduce((sum, row) => sum + row.value, 0);
  return [...kept, { id: 0, kind: 'other', value: rest }];
}
