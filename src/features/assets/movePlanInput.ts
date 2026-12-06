import type { ConsolidationCharacter } from '@/engine/assets/consolidation';
import type { ShipItem } from '@/engine/assets/movePlan';
import type { CharacterAsset } from '@/esi/endpoints';

export interface MovePlanSource {
  characterId: number;
  name: string;
  assets: readonly CharacterAsset[];
}

export interface PickerStack {
  key: string;
  characterId: number;
  locationId: number;
  locationType: CharacterAsset['location_type'];
  typeId: number;
  quantity: number;
  ship: boolean;
}

function stackKey(a: CharacterAsset, characterId: number, ship: boolean): string {
  return `${characterId}:${a.location_id}:${a.type_id}:${ship ? 'ship' : 'loose'}`;
}

function movable(a: CharacterAsset, shipTypeIds: ReadonlySet<number>): 'ship' | 'loose' | null {
  if (a.location_type === 'item' || a.location_type === 'solar_system') return null;
  if (a.is_singleton) return shipTypeIds.has(a.type_id) ? 'ship' : null;
  return 'loose';
}

export function pickerStacks(
  sources: readonly MovePlanSource[],
  shipTypeIds: ReadonlySet<number>
): PickerStack[] {
  const stacks = new Map<string, PickerStack>();
  for (const { characterId, assets } of sources) {
    for (const a of assets) {
      const kind = movable(a, shipTypeIds);
      if (!kind) continue;
      const key = stackKey(a, characterId, kind === 'ship');
      const existing = stacks.get(key);
      if (existing) existing.quantity += a.quantity;
      else
        stacks.set(key, {
          key,
          characterId,
          locationId: a.location_id,
          locationType: a.location_type,
          typeId: a.type_id,
          quantity: a.quantity,
          ship: kind === 'ship',
        });
    }
  }
  return [...stacks.values()];
}

export function selectedPlanCharacters(
  sources: readonly MovePlanSource[],
  shipTypeIds: ReadonlySet<number>,
  selected: ReadonlySet<string>
): ConsolidationCharacter[] {
  const out: ConsolidationCharacter[] = [];
  for (const { characterId, name, assets } of sources) {
    const picked = assets.flatMap((a) => {
      const kind = movable(a, shipTypeIds);
      if (!kind || !selected.has(stackKey(a, characterId, kind === 'ship'))) return [];
      return [
        {
          itemId: a.item_id,
          typeId: a.type_id,
          quantity: a.quantity,
          locationId: a.location_id,
          locationType: a.location_type,
          isSingleton: a.is_singleton ?? false,
        },
      ];
    });
    if (picked.length > 0) out.push({ characterId, name, assets: picked });
  }
  return out;
}

export function fittedRigCounts(sources: readonly MovePlanSource[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const { assets } of sources)
    for (const a of assets)
      if (a.location_type === 'item' && a.location_flag.startsWith('RigSlot'))
        counts.set(a.location_id, (counts.get(a.location_id) ?? 0) + 1);
  return counts;
}

const HOLD_OF_FLAG: Partial<Record<string, ShipItem['hold']>> = {
  Cargo: 'cargo',
  FleetHangar: 'fleetHangar',
};

export function shipContents(
  sources: readonly MovePlanSource[],
  shipTypeIds: ReadonlySet<number>
): Map<number, ShipItem[]> {
  const contents = new Map<number, ShipItem[]>();
  for (const { assets } of sources) {
    const ships = new Set(
      assets.filter((a) => a.is_singleton && shipTypeIds.has(a.type_id)).map((a) => a.item_id)
    );
    for (const a of assets) {
      if (a.location_type !== 'item' || !ships.has(a.location_id)) continue;
      if (a.location_flag.startsWith('RigSlot') || a.location_flag === 'ShipHangar') continue;
      const items = contents.get(a.location_id) ?? [];
      items.push({
        typeId: a.type_id,
        quantity: a.quantity,
        hold: HOLD_OF_FLAG[a.location_flag] ?? null,
      });
      contents.set(a.location_id, items);
    }
  }
  return contents;
}
