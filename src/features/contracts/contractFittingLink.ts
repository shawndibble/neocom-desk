import { inferContractFitting } from '@/engine/contracts/contractFitting';
import type { HullSlotCounts } from '@/engine/fittings/fitCurrency';
import { toLoadOutcome } from '@/engine/fittings/load';
import type { Fitting } from '@/engine/fittings/types';
import { fittingEditLocationFor } from '@/features/fittings/fittingEditLink';
import type { FittingEditLocation } from '@/features/fittings/fittingRoutes';
import { itemKindOfGroup } from '@/sde/itemKind';
import { loadFittingSlots, loadGroupCategories, loadShipTree, loadTypes } from '@/sde/loadSde';

export interface ContractLine {
  type_id: number;
  quantity: number;
  is_included: boolean;
}

export async function contractFitting(lines: readonly ContractLine[]): Promise<Fitting | null> {
  if (!lines.some((line) => line.is_included)) return null;
  const [types, categories, slotByTypeId] = await Promise.all([
    loadTypes(),
    loadGroupCategories(),
    loadFittingSlots(),
  ]);
  const isShip = (typeId: number) =>
    itemKindOfGroup(types[String(typeId)]?.groupID, categories) === 'ship';
  if (!lines.some((line) => line.is_included && isShip(line.type_id))) return null;

  const shipTree = await loadShipTree();
  const hullSlots = (typeId: number): HullSlotCounts | null => {
    const stats = shipTree.ships.find((ship) => ship.typeID === typeId)?.stats;
    return stats === undefined
      ? null
      : {
          high: stats.highSlots,
          medium: stats.medSlots,
          low: stats.lowSlots,
          rig: stats.rigSlots,
        };
  };
  const parts = inferContractFitting(
    lines.map((line) => ({
      typeId: line.type_id,
      quantity: line.quantity,
      isIncluded: line.is_included,
    })),
    { slotByTypeId, isShip, hullSlots }
  );
  if (parts === null) return null;
  const hullName = types[String(parts.hullTypeId)]?.name ?? '';
  const outcome = toLoadOutcome(parts, hullName, 'text');
  return outcome.kind === 'fitting' ? outcome.fitting : null;
}

export async function contractFittingLocation(
  lines: readonly ContractLine[]
): Promise<FittingEditLocation | null> {
  const fitting = await contractFitting(lines);
  return fitting === null ? null : fittingEditLocationFor(fitting);
}
