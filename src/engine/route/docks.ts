export type DockHull = 'any' | 'capital' | 'rorqual' | 'supercapital';

export type DockPlace =
  | { kind: 'station'; id: number; name: string; systemId: number }
  | {
      kind: 'structure';
      id: number;
      name: string;
      systemId: number;
      typeId: number;
      source: 'corp' | 'seen';
    };

const CAPITAL_GROUP_IDS: ReadonlySet<number> = new Set([547, 485, 1538, 4594, 5120]);
const RORQUAL_GROUP_ID = 883;
const SUPERCAPITAL_GROUP_IDS: ReadonlySet<number> = new Set([659, 30]);

const KEEPSTAR_TYPE_IDS: ReadonlySet<number> = new Set([35834, 40340]);
const CAPITAL_STRUCTURE_TYPE_IDS: ReadonlySet<number> = new Set([
  35833, 47512, 47513, 47514, 47515, 47516, 35827,
]);
const TATARA_TYPE_ID = 35836;
const SUBCAP_STRUCTURE_TYPE_IDS: ReadonlySet<number> = new Set([35832, 35825, 35826, 35835]);

export function dockHullOf(groupId: number | null): DockHull {
  if (groupId === null) return 'any';
  if (SUPERCAPITAL_GROUP_IDS.has(groupId)) return 'supercapital';
  if (groupId === RORQUAL_GROUP_ID) return 'rorqual';
  if (CAPITAL_GROUP_IDS.has(groupId)) return 'capital';
  return 'any';
}

function structureDocks(hull: DockHull, typeId: number): boolean {
  if (KEEPSTAR_TYPE_IDS.has(typeId)) return true;
  if (hull === 'supercapital') return false;
  if (CAPITAL_STRUCTURE_TYPE_IDS.has(typeId)) return true;
  if (typeId === TATARA_TYPE_ID) return hull !== 'capital';
  return hull === 'any' && SUBCAP_STRUCTURE_TYPE_IDS.has(typeId);
}

export function canDock(hull: DockHull, place: DockPlace): boolean {
  return place.kind === 'station' ? hull !== 'supercapital' : structureDocks(hull, place.typeId);
}

export function docksBySystem(
  places: readonly DockPlace[],
  hull: DockHull
): Map<number, DockPlace[]> {
  const bySystem = new Map<number, DockPlace[]>();
  const seen = new Set<string>();
  const ordered = [
    ...places.filter((place) => place.kind === 'station'),
    ...places.filter((place) => place.kind === 'structure'),
  ];
  for (const place of ordered) {
    const key = `${place.kind}:${place.id}`;
    if (seen.has(key) || !canDock(hull, place)) continue;
    seen.add(key);
    const list = bySystem.get(place.systemId);
    if (list) list.push(place);
    else bySystem.set(place.systemId, [place]);
  }
  return bySystem;
}
