import type { EftSlotLookup } from '@/engine/fittings/eftLoader';
import { classifyKillmailItem, type KillmailVictim } from '@/engine/fittings/linkLoader';
import { FITTING_SLOT_KINDS, type FittingSlotKind } from '@/engine/fittings/types';

export interface ItemCount {
  typeId: number;
  quantity: number;
  dropped: number;
}

export interface KillItemLine extends ItemCount {
  charge?: ItemCount;
  isCharge?: boolean;
}

export interface KillItemGroup {
  key: FittingSlotKind | 'drones' | 'cargo' | 'other';
  lines: KillItemLine[];
}

type Counts<K> = Map<K, KillItemLine>;

function add<K>(into: Counts<K>, key: K, { charge, ...more }: KillItemLine) {
  const line = into.get(key);
  if (!line) {
    into.set(key, { ...more, ...(charge && { charge: { ...charge } }) });
    return;
  }
  line.quantity += more.quantity;
  line.dropped += more.dropped;
  if (line.charge && charge) {
    line.charge.quantity += charge.quantity;
    line.charge.dropped += charge.dropped;
  }
}

export function killItemGroups(victim: KillmailVictim, slots: EftSlotLookup): KillItemGroup[] {
  const sockets = new Map<
    number,
    { rack: FittingSlotKind; modules: Counts<number>; charges: Counts<number> }
  >();
  const bays = { drone: new Map(), cargo: new Map(), other: new Map() } satisfies Record<
    string,
    Counts<number>
  >;

  for (const item of victim.items ?? []) {
    const dropped = item.quantity_dropped ?? 0;
    const quantity = (item.quantity_destroyed ?? 0) + dropped;
    if (quantity < 1) continue;
    const typeId = item.item_type_id;
    const count = { typeId, quantity, dropped };
    const place = classifyKillmailItem(item, slots);
    if (place.kind === 'module' || place.kind === 'charge') {
      const socket = sockets.get(item.flag) ?? {
        rack: place.rack,
        modules: new Map(),
        charges: new Map(),
      };
      sockets.set(item.flag, socket);
      add(place.kind === 'module' ? socket.modules : socket.charges, typeId, count);
    } else {
      add(bays[place.kind], typeId, count);
    }
  }

  const racks = new Map<FittingSlotKind, Counts<string>>();
  for (const [, { rack, modules, charges }] of [...sockets].sort(([a], [b]) => a - b)) {
    const loaded = [...charges.values()];
    const charge = modules.size > 0 ? loaded.pop() : undefined;
    const lines = racks.get(rack) ?? new Map<string, KillItemLine>();
    racks.set(rack, lines);
    for (const module of modules.values()) {
      add(lines, `${module.typeId}:${charge?.typeId}`, { ...module, charge });
    }
    for (const loose of loaded) add(lines, `${loose.typeId}:`, { ...loose, isCharge: true });
  }

  return [
    ...FITTING_SLOT_KINDS.map((key) => ({ key, counts: racks.get(key) })),
    { key: 'drones' as const, counts: bays.drone },
    { key: 'cargo' as const, counts: bays.cargo },
    { key: 'other' as const, counts: bays.other },
  ].flatMap(({ key, counts }) =>
    counts && counts.size > 0 ? [{ key, lines: [...counts.values()] }] : []
  );
}
