import { HOLOGRAM_SKINS_URL } from './skinsUrl';

export const SHIP_INDEX_URL = `${HOLOGRAM_SKINS_URL}ships.json`;
const BACKDROP_DIR = `${import.meta.env.BASE_URL}hologram/`;
const NEBULA_FACES = 6;

interface HullEntry {
  mesh: string;
  normalMaps: string[];
}

export interface ShipIndex {
  types: Record<string, string>;
  hulls: Record<string, HullEntry>;
}

export type ShipFiles = HullEntry;

export interface Hologram {
  ship(typeId: number): ShipFiles | undefined;
}

export const BACKDROP = {
  nebula: Array.from({ length: NEBULA_FACES }, (_, i) => `${BACKDROP_DIR}nebula-${i}.webp`),
  grid: `${BACKDROP_DIR}grid.webp`,
};

function hullFiles({ mesh, normalMaps }: HullEntry): ShipFiles {
  return {
    mesh: `${HOLOGRAM_SKINS_URL}hulls/${mesh}.hull`,
    normalMaps: normalMaps.map((file) => `${HOLOGRAM_SKINS_URL}normals/${file}.webp`),
  };
}

export function readHologram(index: ShipIndex): Hologram {
  return {
    ship(typeId) {
      const name = index.types[typeId];
      const hull = name === undefined ? undefined : index.hulls[name];
      return hull && hullFiles(hull);
    },
  };
}

export function shipIndexUrls(index: ShipIndex): string[] {
  return [
    ...new Set([
      SHIP_INDEX_URL,
      ...BACKDROP.nebula,
      BACKDROP.grid,
      ...Object.values(index.hulls).flatMap((hull) => {
        const { mesh, normalMaps } = hullFiles(hull);
        return [mesh, ...normalMaps];
      }),
    ]),
  ];
}

export async function fetchShipIndex(): Promise<ShipIndex> {
  const response = await fetch(SHIP_INDEX_URL);
  if (!response.ok) throw new Error(`ships.json: ${response.status}`);
  return (await response.json()) as ShipIndex;
}
