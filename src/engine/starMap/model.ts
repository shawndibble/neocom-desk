import type { JumpGraphData, SolarSystemEntry, StarMapData } from '@/sde/marketTypes';

export interface MapSystem {
  id: number;
  name: string;
  x: number;
  y: number;
  security: number;
  regionId: number;
  constellationId: number;
}

export type EdgeKind = 'long' | 'region' | 'cross' | 'inner';

export interface MapEdge {
  a: MapSystem;
  b: MapSystem;
  kind: EdgeKind;
}

export interface MapRegion {
  id: number;
  name: string;
  x: number;
  y: number;
}

export interface StarMapModel {
  size: number;
  systems: readonly MapSystem[];
  byId: ReadonlyMap<number, MapSystem>;
  indexOf: ReadonlyMap<number, number>;
  edges: readonly MapEdge[];
  neighbours: ReadonlyMap<number, readonly number[]>;
  regions: readonly MapRegion[];
  regionName: (id: number) => string;
  constellationName: (id: number) => string;
  regionView?: boolean;
}

export const LONG_EDGE = 500;

function edgeKind(a: MapSystem, b: MapSystem): EdgeKind {
  if (a.regionId !== b.regionId)
    return Math.hypot(a.x - b.x, a.y - b.y) > LONG_EDGE ? 'long' : 'region';
  return a.constellationId === b.constellationId ? 'inner' : 'cross';
}

export function buildStarMapModel(
  starMap: StarMapData,
  solarSystems: readonly SolarSystemEntry[],
  jumps: JumpGraphData
): StarMapModel {
  const info = new Map(solarSystems.map((s) => [s.id, s]));
  const systems: MapSystem[] = [];
  for (let i = 0; i < starMap.systems.length; i += 4) {
    const s = info.get(starMap.systems[i]);
    if (!s) continue;
    systems.push({
      id: s.id,
      name: s.name,
      x: starMap.systems[i + 1],
      y: starMap.systems[i + 2],
      security: s.security,
      regionId: s.regionId,
      constellationId: starMap.systems[i + 3],
    });
  }
  const byId = new Map(systems.map((s) => [s.id, s]));
  const edges: MapEdge[] = [];
  const neighbours = new Map<number, number[]>();
  for (const a of systems) {
    const near = (jumps[a.id] ?? []).filter((id) => byId.has(id));
    neighbours.set(a.id, near);
    for (const id of near) {
      const b = byId.get(id)!;
      if (a.id < b.id) edges.push({ a, b, kind: edgeKind(a, b) });
    }
  }
  const sums = new Map<number, { x: number; y: number; n: number }>();
  for (const s of systems) {
    const sum = sums.get(s.regionId) ?? { x: 0, y: 0, n: 0 };
    sums.set(s.regionId, { x: sum.x + s.x, y: sum.y + s.y, n: sum.n + 1 });
  }
  const regionName = (id: number) => starMap.regions[id] ?? '';
  return {
    size: starMap.size,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges,
    neighbours,
    regions: [...sums]
      .sort(([a], [b]) => a - b)
      .map(([id, { x, y, n }]) => ({ id, name: regionName(id), x: x / n, y: y / n })),
    regionName,
    constellationName: (id) => starMap.constellations[id] ?? '',
  };
}

export function onMapSystemId(model: StarMapModel, systemId: number | null): number | null {
  return systemId !== null && model.byId.has(systemId) ? systemId : null;
}
