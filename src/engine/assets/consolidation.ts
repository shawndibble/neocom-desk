export interface ConsolidationAsset {
  itemId: number;
  typeId: number;
  quantity: number;
  locationId: number;
  locationType: 'station' | 'solar_system' | 'item' | 'other';
  isSingleton: boolean;
}

export interface ConsolidationCharacter {
  characterId: number;
  name: string;
  assets: readonly ConsolidationAsset[];
}

export interface ConsolidationLine {
  typeId: number;
  quantity: number;
  m3: number | null;
}

export function isHangarStock(a: ConsolidationAsset): boolean {
  return !a.isSingleton && a.locationType !== 'item' && a.locationType !== 'solar_system';
}

export function consolidationLine(
  typeId: number,
  quantity: number,
  unitM3: ReadonlyMap<number, number>
): ConsolidationLine {
  const unit = unitM3.get(typeId);
  return { typeId, quantity, m3: unit === undefined ? null : unit * quantity };
}
