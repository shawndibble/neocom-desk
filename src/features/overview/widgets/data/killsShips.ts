import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { count, joinNotes } from './builderKit';
import type { KillmailEntry } from './killmailFeed';
import type { TableModel } from './types';

const K = 'overview.widgets.kills.ships';

interface ShipTotals {
  typeId: number;
  kills: number;
  losses: number;
  destroyed: number;
  lost: number;
}

export function topShips(entries: readonly KillmailEntry[]): {
  ships: ShipTotals[];
  unknown: number;
  unvalued: number;
} {
  const byShip = new Map<number, ShipTotals>();
  let unknown = 0;
  let unvalued = 0;
  for (const entry of entries) {
    if (entry.flownTypeId === null) {
      unknown += 1;
      continue;
    }
    if (entry.value === null) unvalued += 1;
    const ship = byShip.get(entry.flownTypeId) ?? {
      typeId: entry.flownTypeId,
      kills: 0,
      losses: 0,
      destroyed: 0,
      lost: 0,
    };
    if (entry.side === 'kill') {
      ship.kills += 1;
      ship.destroyed += entry.value ?? 0;
    } else {
      ship.losses += 1;
      ship.lost += entry.value ?? 0;
    }
    byShip.set(entry.flownTypeId, ship);
  }
  const ships = [...byShip.values()].sort(
    (a, b) =>
      b.kills + b.losses - (a.kills + a.losses) ||
      b.destroyed + b.lost - (a.destroyed + a.lost) ||
      a.typeId - b.typeId
  );
  return { ships, unknown, unvalued };
}

const isk = (value: number) => ({ text: formatIskCompact(value), iskAmount: value });

export function topShipsTable(
  t: Translate,
  entries: readonly KillmailEntry[],
  shipName: (typeId: number) => string
): TableModel | undefined {
  const { ships, unknown, unvalued } = topShips(entries);
  if (ships.length === 0) return undefined;
  return {
    columns: [
      { key: 'ship', label: t(`${K}.col.ship`), priority: 0 },
      { key: 'kills', label: t(`${K}.col.kills`), align: 'end', priority: 1 },
      { key: 'losses', label: t(`${K}.col.losses`), align: 'end', priority: 2 },
      { key: 'destroyed', label: t(`${K}.col.destroyed`), align: 'end', priority: 3 },
      { key: 'lost', label: t(`${K}.col.lost`), align: 'end', priority: 4 },
    ],
    rows: ships.map((ship) => ({
      key: String(ship.typeId),
      cells: [
        shipName(ship.typeId),
        count(ship.kills),
        count(ship.losses),
        isk(ship.destroyed),
        isk(ship.lost),
      ],
      info: { typeId: ship.typeId },
    })),
    fitWidth: true,
    footer:
      joinNotes(
        unknown > 0 && t(`${K}.unknown`, { count: unknown }),
        unvalued > 0 && t(`${K}.unvalued`, { count: unvalued })
      ) || undefined,
  };
}
