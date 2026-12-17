import {
  FUEL_BLOCK_NAMES,
  fuelToBuy,
  mostHeldFuelBlock,
  type HangarFuel,
} from '@/engine/corp/fuelPlan';
import { FUEL_BLOCK_TYPE_IDS } from '@/engine/corp/starbases';
import { targetsForCorp, type CorpStockTargets } from '@/features/corp/stockTargets';

export interface FuelHangarSummary {
  stock: number;
  byLocation: ReadonlyMap<number, number>;
  toBuy: number;
  buyBlockName: string;
  target: { owned: number; target: number } | null;
}

export function fuelHangarSummary(input: {
  corporationIds: readonly number[];
  hangars: ReadonlyMap<number, { hangar: HangarFuel }>;
  needed: number;
  targets: CorpStockTargets;
}): FuelHangarSummary | null {
  const { corporationIds, hangars, needed, targets } = input;
  const read = corporationIds.map((id) => hangars.get(id)?.hangar);
  if (read.length === 0 || read.some((hangar) => hangar === undefined)) return null;
  const byLocation = new Map<number, number>();
  const byType = new Map<number, number>();
  let stock = 0;
  for (const hangar of read) {
    if (!hangar) continue;
    stock += hangar.total;
    for (const [id, qty] of hangar.byLocation) byLocation.set(id, (byLocation.get(id) ?? 0) + qty);
    for (const [id, qty] of hangar.byType) byType.set(id, (byType.get(id) ?? 0) + qty);
  }
  const corpTargets =
    corporationIds.length === 1 ? targetsForCorp(targets, corporationIds[0]) : null;
  let targetTotal = 0;
  for (const typeId of FUEL_BLOCK_TYPE_IDS) targetTotal += corpTargets?.get(typeId) ?? 0;
  return {
    stock,
    byLocation,
    toBuy: fuelToBuy(needed, stock),
    buyBlockName: FUEL_BLOCK_NAMES.get(mostHeldFuelBlock(byType)) ?? '',
    target: targetTotal > 0 ? { owned: stock, target: targetTotal } : null,
  };
}
