import {
  consolidationLine,
  isHangarStock,
  type ConsolidationCharacter,
  type ConsolidationLine,
} from './consolidation';
import {
  packHauls,
  type Haul,
  type PackHold,
  type PackHoldKind,
  type PackLine,
} from './haulPacking';

export type { Haul, HoldLoad, PackHold } from './haulPacking';

export interface ShipItem {
  typeId: number;
  quantity: number;
  hold: PackHoldKind | null;
}

export interface ShipLoad {
  itemId: number;
  typeId: number;
  haul: Haul;
}

export interface MoveHullOwnedAt {
  systemId: number;
  jumps: number | null;
  characterName: string;
}

export interface MoveHull {
  typeId: number;
  name: string;
  hullClass: string;
  capacityM3: number;
  holds: PackHold[];
  owned: boolean;
  ownedAt?: MoveHullOwnedAt;
  canFly: boolean;
}

export interface MovePickupGroup {
  locationId: number;
  lines: ConsolidationLine[];
  ships: { itemId: number; typeId: number }[];
  packed: { itemId: number; typeId: number }[];
  shipLoads: ShipLoad[];
  unknownVolume: { typeId: number; quantity: number }[];
  totalM3: number;
}

export interface MoveCharacterPlan {
  characterId: number;
  name: string;
  pickups: MovePickupGroup[];
  totalM3: number;
}

export interface PickupHauls {
  characterId: number;
  locationId: number;
  hauls: Haul[];
  unfit: PackLine[];
  overLimit: PackLine[];
  tooBigShips: PackLine[];
}

export interface HaulerOption {
  hull: MoveHull;
  trips: number;
  pickups: PickupHauls[];
  unfitCount: number;
  overLimitCount: number;
  tooBigCount: number;
}

export const CUSTOM_HAULER_TYPE_ID = 0;

export const MAX_CUSTOM_HAULS = 10_000;

export function customM3Problem(m3: number, totalM3: number): 'invalid' | 'tooSmall' | null {
  if (!Number.isFinite(m3) || m3 <= 0) return 'invalid';
  return totalM3 / m3 > MAX_CUSTOM_HAULS ? 'tooSmall' : null;
}

export type HaulerOverride = { hullTypeId: number } | { customM3: number };

export interface MovePlan {
  perCharacter: MoveCharacterPlan[];
  totals: {
    stacks: number;
    totalM3: number;
    characters: number;
    shipsToFly: number;
    haulM3: number;
    unknownVolumeCount: number;
    unpricedCount: number;
    trips: number | null;
  };
  suggested: HaulerOption | null;
  active: HaulerOption | null;
  comparison: HaulerOption[];
}

function haulQuantities(hauls: readonly Haul[]): Map<number, number> {
  const quantities = new Map<number, number>();
  for (const haul of hauls)
    for (const hold of haul.holds)
      for (const l of hold.lines)
        quantities.set(l.typeId, (quantities.get(l.typeId) ?? 0) + l.quantity);
  return quantities;
}

export function haulerLines(pickup: MovePickupGroup): ConsolidationLine[] {
  const loaded = haulQuantities(pickup.shipLoads.map((l) => l.haul));
  return pickup.lines.flatMap((l) => {
    const quantity = l.quantity - (loaded.get(l.typeId) ?? 0);
    if (quantity <= 0) return [];
    return [
      { typeId: l.typeId, quantity, m3: l.m3 === null ? null : (l.m3 / l.quantity) * quantity },
    ];
  });
}

function packLines(
  lines: readonly ConsolidationLine[],
  unitIsk: ReadonlyMap<number, number> | undefined
): PackLine[] {
  return lines
    .filter((l) => l.m3 !== null && l.m3 > 0)
    .map((l) => ({
      typeId: l.typeId,
      quantity: l.quantity,
      unitM3: l.m3! / l.quantity,
      ...(unitIsk?.has(l.typeId) ? { unitIsk: unitIsk.get(l.typeId) } : {}),
    }));
}

function shipRoom(
  holds: readonly PackHold[] | undefined,
  aboard: readonly ShipItem[],
  unitM3: ReadonlyMap<number, number>
): PackHold[] {
  if (!holds) return [];
  const used = new Map<PackHoldKind, number>();
  for (const item of aboard) {
    if (item.hold === null) continue;
    const unit = unitM3.get(item.typeId);
    if (unit === undefined) return [];
    used.set(item.hold, (used.get(item.hold) ?? 0) + unit * item.quantity);
  }
  return holds.map((h) => ({ kind: h.kind, capacityM3: h.capacityM3 - (used.get(h.kind) ?? 0) }));
}

function loadShips(
  ships: readonly { itemId: number; typeId: number }[],
  lines: readonly ConsolidationLine[],
  input: {
    unitM3: ReadonlyMap<number, number>;
    unitIsk?: ReadonlyMap<number, number>;
    maxIskPerHaul?: number | null;
    shipContents?: ReadonlyMap<number, readonly ShipItem[]>;
    shipHolds?: ReadonlyMap<number, readonly PackHold[]>;
  }
): ShipLoad[] {
  const rooms = ships
    .map((ship) => ({
      ship,
      holds: shipRoom(
        input.shipHolds?.get(ship.typeId),
        input.shipContents?.get(ship.itemId) ?? [],
        input.unitM3
      ),
    }))
    .map((r) => ({ ...r, free: r.holds.reduce((sum, h) => sum + Math.max(0, h.capacityM3), 0) }))
    .filter((r) => r.free > 0)
    .sort((a, b) => b.free - a.free || a.ship.itemId - b.ship.itemId);
  let left = packLines(lines, input.unitIsk);
  const loads: ShipLoad[] = [];
  for (const { ship, holds } of rooms) {
    const [haul] = packHauls(left, holds, input.maxIskPerHaul).hauls;
    if (!haul) continue;
    loads.push({ itemId: ship.itemId, typeId: ship.typeId, haul });
    const taken = haulQuantities([haul]);
    left = left
      .map((l) => ({ ...l, quantity: l.quantity - (taken.get(l.typeId) ?? 0) }))
      .filter((l) => l.quantity > 0);
  }
  return loads;
}

interface PickupAccumulator {
  quantities: Map<number, number>;
  ships: MovePickupGroup['ships'];
  packed: MovePickupGroup['ships'];
}

export function planMove(input: {
  destinationLocationIds: ReadonlySet<number>;
  characters: readonly ConsolidationCharacter[];
  unitM3: ReadonlyMap<number, number>;
  shipTypeIds: ReadonlySet<number>;
  packedShipIds?: ReadonlySet<number>;
  shipContents?: ReadonlyMap<number, readonly ShipItem[]>;
  shipHolds?: ReadonlyMap<number, readonly PackHold[]>;
  hulls: readonly MoveHull[];
  unitIsk?: ReadonlyMap<number, number>;
  maxIskPerHaul?: number | null;
  haulerOverride?: HaulerOverride;
}): MovePlan {
  const perCharacter: MoveCharacterPlan[] = [];

  for (const { characterId, name, assets } of input.characters) {
    const groups = new Map<number, PickupAccumulator>();
    for (const a of assets) {
      if (a.locationType === 'item' || a.locationType === 'solar_system') continue;
      if (input.destinationLocationIds.has(a.locationId)) continue;
      const isShip = a.isSingleton && input.shipTypeIds.has(a.typeId);
      const packed = isShip && input.packedShipIds?.has(a.itemId) === true;
      if (!isShip && !isHangarStock(a)) continue;
      let group = groups.get(a.locationId);
      if (!group)
        groups.set(a.locationId, (group = { quantities: new Map(), ships: [], packed: [] }));
      if (isShip && !packed) group.ships.push({ itemId: a.itemId, typeId: a.typeId });
      else if (packed) {
        group.packed.push({ itemId: a.itemId, typeId: a.typeId });
        for (const item of [a, ...(input.shipContents?.get(a.itemId) ?? [])])
          group.quantities.set(
            item.typeId,
            (group.quantities.get(item.typeId) ?? 0) + item.quantity
          );
      } else group.quantities.set(a.typeId, (group.quantities.get(a.typeId) ?? 0) + a.quantity);
    }
    if (groups.size === 0) continue;

    const pickups: MovePickupGroup[] = [];
    for (const [locationId, { quantities, ships, packed }] of groups) {
      const all = [...quantities].map(([typeId, quantity]) =>
        consolidationLine(typeId, quantity, input.unitM3)
      );
      const lines = all.filter((l) => l.m3 !== null);
      lines.sort((a, b) => (b.m3 ?? 0) - (a.m3 ?? 0) || a.typeId - b.typeId);
      const unknownVolume = all
        .filter((l) => l.m3 === null)
        .map(({ typeId, quantity }) => ({ typeId, quantity }))
        .sort((a, b) => a.typeId - b.typeId);
      ships.sort((a, b) => a.itemId - b.itemId);
      packed.sort((a, b) => a.itemId - b.itemId);
      pickups.push({
        locationId,
        lines,
        ships,
        packed,
        shipLoads: loadShips(ships, lines, input),
        unknownVolume,
        totalM3: lines.reduce((sum, l) => sum + (l.m3 ?? 0), 0),
      });
    }
    pickups.sort((a, b) => b.totalM3 - a.totalM3 || a.locationId - b.locationId);
    perCharacter.push({
      characterId,
      name,
      pickups,
      totalM3: pickups.reduce((sum, p) => sum + p.totalM3, 0),
    });
  }

  const pickups = perCharacter.flatMap((c) => c.pickups);
  const totalM3 = perCharacter.reduce((sum, c) => sum + c.totalM3, 0);
  const haulM3 = pickups.reduce(
    (sum, p) => sum + haulerLines(p).reduce((n, l) => n + (l.m3 ?? 0), 0),
    0
  );

  const optionFor = (hull: MoveHull): HaulerOption => {
    const packed = perCharacter.flatMap((c) =>
      c.pickups.map((p): PickupHauls => {
        const lines = packLines(haulerLines(p), input.unitIsk);
        const { hauls, unfit, overLimit } = packHauls(lines, hull.holds, input.maxIskPerHaul);
        const tooBigShips: PackLine[] = [];
        const stillUnfit: PackLine[] = [];
        for (const u of unfit) {
          const packedHere = p.packed.filter((s) => s.typeId === u.typeId).length;
          const flown = Math.min(u.quantity, packedHere);
          if (flown > 0) tooBigShips.push({ ...u, quantity: flown });
          if (u.quantity > flown) stillUnfit.push({ ...u, quantity: u.quantity - flown });
        }
        return {
          characterId: c.characterId,
          locationId: p.locationId,
          hauls,
          unfit: stillUnfit,
          overLimit,
          tooBigShips,
        };
      })
    );
    return {
      hull,
      pickups: packed.filter(
        (p) =>
          p.hauls.length > 0 ||
          p.unfit.length > 0 ||
          p.overLimit.length > 0 ||
          p.tooBigShips.length > 0
      ),
      trips: packed.reduce((sum, p) => sum + p.hauls.length, 0),
      unfitCount: packed.reduce((sum, p) => sum + p.unfit.length, 0),
      overLimitCount: packed.reduce((sum, p) => sum + p.overLimit.length, 0),
      tooBigCount: packed.reduce(
        (sum, p) => sum + p.tooBigShips.reduce((n, u) => n + u.quantity, 0),
        0
      ),
    };
  };

  const comparison: HaulerOption[] = [];
  if (haulM3 > 0) {
    for (const hull of input.hulls.filter((h) => h.canFly && h.holds.length > 0)) {
      comparison.push(optionFor(hull));
    }
  }
  comparison.sort(
    (a, b) =>
      a.unfitCount - b.unfitCount ||
      a.trips + a.tooBigCount - (b.trips + b.tooBigCount) ||
      a.hull.capacityM3 - b.hull.capacityM3 ||
      a.hull.typeId - b.hull.typeId
  );
  const suggested = comparison[0] ?? null;

  const override = input.haulerOverride;
  let active = suggested;
  if (override && haulM3 > 0) {
    if ('customM3' in override) {
      const m3 = override.customM3;
      if (customM3Problem(m3, haulM3) === null)
        active = optionFor({
          typeId: CUSTOM_HAULER_TYPE_ID,
          name: '',
          hullClass: '',
          capacityM3: m3,
          holds: [{ kind: 'cargo', capacityM3: m3 }],
          owned: false,
          canFly: true,
        });
    } else {
      active = comparison.find((o) => o.hull.typeId === override.hullTypeId) ?? suggested;
    }
  }

  return {
    perCharacter,
    totals: {
      stacks: pickups.reduce((sum, p) => sum + p.lines.length, 0),
      totalM3,
      characters: perCharacter.length,
      shipsToFly: pickups.reduce((sum, p) => sum + p.ships.length, 0),
      haulM3,
      unknownVolumeCount: pickups.reduce((sum, p) => sum + p.unknownVolume.length, 0),
      unpricedCount: pickups.reduce(
        (sum, p) => sum + p.lines.filter((l) => !input.unitIsk?.has(l.typeId)).length,
        0
      ),
      trips: active?.trips ?? null,
    },
    suggested,
    active,
    comparison,
  };
}
