import { loadPlanetSystems, loadStargateSystems } from './loadSde';
import { memoizeAsync, type MemoizedAsync } from '@/lib/memoizeAsync';
import { registerTestReset } from '@/lib/testResets';

export interface BakedPlanet {
  systemId: number;
  typeId: number;
  celestialIndex: number;
}

export interface BakedStargate {
  systemId: number;
  destinationSystemId: number;
  position: { x: number; y: number; z: number };
}

const KM = 1000;

function indexBySystem<T>(
  load: () => Promise<Record<string, number[]>>,
  width: number,
  row: (systemId: number, fields: number[]) => T
): MemoizedAsync<ReadonlyMap<number, T> | null> {
  return memoizeAsync(
    async () => {
      const byId = new Map<number, T>();
      for (const [systemId, flat] of Object.entries(await load())) {
        for (let i = 0; i < flat.length; i += width) {
          byId.set(flat[i], row(Number(systemId), flat.slice(i + 1, i + width)));
        }
      }
      return byId;
    },
    { fallback: null }
  );
}

const planets = indexBySystem(
  () => loadPlanetSystems(),
  3,
  (systemId, [typeId, celestialIndex]) => ({
    systemId,
    typeId,
    celestialIndex,
  })
);

const stargates = indexBySystem(
  () => loadStargateSystems(),
  5,
  (systemId, [destinationSystemId, x, y, z]) => ({
    systemId,
    destinationSystemId,
    position: { x: x * KM, y: y * KM, z: z * KM },
  })
);

export async function lookupPlanet(planetId: number): Promise<BakedPlanet | null | undefined> {
  const byId = await planets();
  return byId ? (byId.get(planetId) ?? null) : undefined;
}

export async function lookupStargate(
  stargateId: number
): Promise<BakedStargate | null | undefined> {
  const byId = await stargates();
  return byId ? (byId.get(stargateId) ?? null) : undefined;
}

export function clearCelestialIndex(): void {
  planets.reset();
  stargates.reset();
}

registerTestReset(clearCelestialIndex);
