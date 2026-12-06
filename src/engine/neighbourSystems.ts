export interface NeighbourSystem {
  id: number;
  name: string;
  security: number;
}

export function neighbourSystems(
  graph: ReadonlyMap<number, readonly number[]>,
  systems: ReadonlyMap<number, NeighbourSystem>,
  systemId: number
): NeighbourSystem[] {
  const found: NeighbourSystem[] = [];
  for (const id of graph.get(systemId) ?? []) {
    const system = systems.get(id);
    if (system) found.push({ id: system.id, name: system.name, security: system.security });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
