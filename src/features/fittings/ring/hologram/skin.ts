import { HOLOGRAM_SKINS_URL } from './skinsUrl';
export interface SkinMaterial {
  color: [number, number, number];
  metal: number;
  rough: number;
}

export interface SkinColors {
  materials: SkinMaterial[];
  primary: [number, number, number];
  secondary: [number, number, number];
  tertiary: [number, number, number];
}

export type Light = [
  x: number,
  y: number,
  z: number,
  size: number,
  kind: number,
  rate: number,
  phase: number,
];

export interface Skin {
  sets: (ImageBitmap | null)[];
  colors: SkinColors;
  engines: number[][];
  lights: Light[];
}

interface SkinIndex {
  types: Record<string, [hull: string, faction: string]>;
  hulls: Record<string, (string | null)[]>;
  engines?: Record<string, number[][]>;
  lights?: Record<string, Light[]>;
  factions: Record<string, SkinColors>;
}

const BASE = HOLOGRAM_SKINS_URL;

let index: Promise<SkinIndex | null> | null = null;

async function readIndex(): Promise<SkinIndex | null> {
  const response = await fetch(`${BASE}skins.json`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`skins.json: ${response.status}`);
  const type = response.headers.get('content-type') ?? '';
  return type.includes('json') ? ((await response.json()) as SkinIndex) : null;
}

function loadIndex(): Promise<SkinIndex | null> {
  index ??= readIndex().catch((error: unknown) => {
    index = null;
    throw error;
  });
  return index;
}

export async function loadSkin(
  typeId: number,
  partCount: number,
  signal: AbortSignal
): Promise<Skin | null> {
  const skins = await loadIndex();
  const [hull, faction] = skins?.types[typeId] ?? [];
  const names = hull === undefined ? undefined : skins?.hulls[hull];
  const colors = faction === undefined ? undefined : skins?.factions[faction];
  if (!names || !colors || names.length !== partCount) return null;
  const cache = new Map<string, Promise<ImageBitmap>>();
  const image = (name: string) => {
    let loaded = cache.get(name);
    if (!loaded) {
      loaded = fetch(`${BASE}sets/${name}.webp`, { signal })
        .then((response) => {
          if (!response.ok) throw new Error(`${name}: ${response.status}`);
          return response.blob();
        })
        .then((blob) =>
          createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
        );
      cache.set(name, loaded);
    }
    return loaded;
  };
  const settled = await Promise.allSettled(
    names.map((name) => (name === null ? null : image(name)))
  );
  const failed = settled.find((result) => result.status === 'rejected');
  if (failed) {
    for (const result of settled) if (result.status === 'fulfilled') result.value?.close();
    throw failed.reason;
  }
  const sets = settled.map((result) => (result.status === 'fulfilled' ? result.value : null));
  return {
    sets,
    colors,
    engines: skins?.engines?.[hull ?? ''] ?? [],
    lights: skins?.lights?.[hull ?? ''] ?? [],
  };
}
