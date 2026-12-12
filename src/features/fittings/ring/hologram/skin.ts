import { readEffectDraws, type EffectDraws, type EffectSet } from './effects';
import type { GlowSet } from './glows';
import { HOLOGRAM_SKINS_URL } from './skinsUrl';
import type { MoveEntry } from './moves';
import type { StanceEntry } from './stances';
import type { SpinEntry } from './spins';
type Rgb = [number, number, number];

export interface SkinMaterial {
  diffuse: Rgb;
  fresnel: Rgb;
  dust: Rgb;
  gloss: number;
}

export interface AreaColors {
  materials: [SkinMaterial, SkinMaterial, SkinMaterial, SkinMaterial];
  glow: Rgb;
}

export interface SkinColors extends AreaColors {
  areas?: Record<string, AreaColors>;
  spotlight?: Rgb[];
}

export type Cone = [
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  intensity: number,
  tone: number,
];

export type Light = [
  x: number,
  y: number,
  z: number,
  size: number,
  kind: number,
  rate: number,
  phase: number,
];

export interface SkinDecal {
  rows: number[];
  axis: number[];
}

export interface PlaneSet<Texture> {
  maps: Texture[];
  haze: number;
  atlas: number;
  items: number[][];
}

export function skinBitmaps(skin: Skin): (ImageBitmap | null | undefined)[] {
  return [
    ...skin.sets,
    ...skin.surfaces,
    ...skin.normals,
    skin.decals?.atlas,
    skin.occlusion?.map,
    ...skin.planes.flatMap((set) => set.maps),
    ...skin.glows.flatMap((set) => set.maps),
    ...skinEffects(skin).flatMap((set) => set.layers.flatMap((layer) => layer.maps)),
  ];
}

export function skinEffects(skin: Skin): readonly EffectDraws<ImageBitmap>[] {
  return skin.smartLights ? [...skin.effects, skin.smartLights] : skin.effects;
}

export function recessShading(
  occlusion: Skin['occlusion'],
  vertices: number,
  tallest: number
): ImageBitmap | null {
  if (occlusion === null || occlusion.vertices !== vertices) return null;
  const { map } = occlusion;
  return map.height <= tallest && map.width * map.height >= vertices ? map : null;
}

export interface Skin {
  sets: (ImageBitmap | null)[];
  surfaces: (ImageBitmap | null)[];
  normals: (ImageBitmap | null)[];
  colors: SkinColors;
  areaRuns: number[][] | null;
  spins: SpinEntry | null;
  moves: MoveEntry | null;
  engines: number[][];
  lights: Light[];
  cones: Cone[];
  decals: { atlas: ImageBitmap; items: SkinDecal[] } | null;
  planes: PlaneSet<ImageBitmap>[];
  planeTints: number[][];
  glows: GlowSet<ImageBitmap>[];
  glowTints: number[][];
  effects: EffectSet<ImageBitmap>[];
  smartLights: EffectDraws<ImageBitmap> | null;
  pointLights: unknown;
  occlusion: { map: ImageBitmap; vertices: number } | null;
}

interface SkinIndex {
  types: Record<string, [hull: string, faction: string]>;
  hulls: Record<string, (string | null)[]>;
  engines?: Record<string, number[][]>;
  lights?: Record<string, Light[]>;
  cones?: Record<string, Cone[]>;
  normals?: Record<string, string>;
  surfaces?: Record<string, string>;
  areas?: Record<string, number[][]>;
  spins?: Record<string, SpinEntry>;
  moves?: Record<string, MoveEntry>;
  stances?: Record<string, string>;
  decals?: Record<string, { file: string; items: SkinDecal[] }>;
  planes?: Record<string, PlaneSet<string>[]>;
  planeTints?: Record<string, number[][]>;
  glows?: Record<string, GlowSet<string>[]>;
  glowTints?: Record<string, number[][]>;
  effects?: { hulls: Record<string, EffectSet<string>[]>; groups: Record<string, string[]> };
  pointLights?: Record<string, Record<string, unknown>>;
  smartLights?: Record<string, Record<string, unknown>>;
  occlusion?: Record<string, { file?: unknown; vertices?: unknown }>;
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

export type IdlePose = Pick<Skin, 'spins' | 'moves' | 'lights' | 'engines' | 'cones'>;

export async function loadIdlePose(typeId: number): Promise<IdlePose | null> {
  const skins = await loadIndex();
  const [hull] = skins?.types[typeId] ?? [];
  if (hull === undefined) return null;
  return {
    spins: skins?.spins?.[hull] ?? null,
    moves: skins?.moves?.[hull] ?? null,
    lights: skins?.lights?.[hull] ?? [],
    engines: skins?.engines?.[hull] ?? [],
    cones: skins?.cones?.[hull] ?? [],
  };
}

export async function loadStances(
  typeId: number,
  signal: AbortSignal
): Promise<StanceEntry | null> {
  const skins = await loadIndex();
  const [hull] = skins?.types[typeId] ?? [];
  const file = hull === undefined ? undefined : skins?.stances?.[hull];
  if (file === undefined) return null;
  const response = await fetch(`${BASE}stances/${file}.json`, { signal });
  if (!response.ok) throw new Error(`stances/${file}.json: ${response.status}`);
  return (await response.json()) as StanceEntry;
}

export async function loadSkin(
  typeId: number,
  partCount: number,
  signal: AbortSignal
): Promise<Skin | null> {
  const skins = await loadIndex();
  const [hull, faction] = skins?.types[typeId] ?? [];
  const own = `${hull}__${faction}`;
  const names = hull === undefined ? undefined : (skins?.hulls[own] ?? skins?.hulls[hull]);
  const colors = faction === undefined ? undefined : skins?.factions[faction];
  if (!names || !colors || names.length !== partCount) return null;
  const cache = new Map<string, Promise<ImageBitmap>>();
  const image = (file: string, folder = 'sets') => {
    let loaded = cache.get(`${folder}/${file}`);
    if (!loaded) {
      loaded = fetch(`${BASE}${folder}/${file}.webp`, { signal })
        .then((response) => {
          if (!response.ok) throw new Error(`${file}: ${response.status}`);
          return response.blob();
        })
        .then((blob) =>
          createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
        );
      cache.set(`${folder}/${file}`, loaded);
    }
    return loaded;
  };
  const orNull = <Loaded>(loading: Promise<Loaded>) =>
    loading.catch((error: unknown) => {
      if (signal.aborted) throw error;
      return null;
    });
  const normalFiles = skins?.normals ?? {};
  const wanted = names.map((name) => (name === null ? null : image(name)));
  const optional = (files: Record<string, string>) =>
    names.map((name) => {
      const file = name === null ? undefined : files[name];
      if (file === undefined) return null;
      return orNull(image(file));
    });
  const wantedNormals = optional(normalFiles);
  const wantedSurfaces = optional(skins?.surfaces ?? {});
  const decalEntry = skins?.decals?.[own];
  const wantedDecals = decalEntry
    ? orNull(
        fetch(`${BASE}decals/${decalEntry.file}.webp`, { signal })
          .then((response) => (response.ok ? response.blob() : null))
          .then((blob) =>
            blob
              ? createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
              : null
          )
      )
    : Promise.resolve(null);
  const shading = skins?.occlusion?.[hull ?? ''];
  const shadingFile = typeof shading?.file === 'string' ? shading.file : null;
  const shadedVertices = typeof shading?.vertices === 'number' ? shading.vertices : null;
  const wantedOcclusion =
    shadingFile !== null && shadedVertices !== null
      ? orNull(image(shadingFile, 'occlusion'))
      : Promise.resolve(null);
  const planeTints = skins?.planeTints?.[own];
  const planeSets = planeTints ? (skins?.planes?.[hull ?? ''] ?? []) : [];
  const glowTints = skins?.glowTints?.[own];
  const glowSets = glowTints ? (skins?.glows?.[hull ?? ''] ?? []) : [];
  const planeFiles = [...new Set([...planeSets, ...glowSets].flatMap((set) => set.maps))];
  const wantedPlanes = planeFiles.map((file) => orNull(image(file, 'planes')));
  const shownGroups = skins?.effects?.groups[faction ?? ''] ?? [];
  const smartLights = readEffectDraws(skins?.smartLights?.[hull ?? '']?.[faction ?? '']);
  const effectSets = (skins?.effects?.hulls[hull ?? ''] ?? []).filter((set) =>
    shownGroups.includes(set.group)
  );
  const effectFiles = [
    ...new Set(
      [...effectSets, ...(smartLights ? [smartLights] : [])].flatMap((set) =>
        set.layers.flatMap((layer) => layer.maps)
      )
    ),
  ];
  const wantedEffects = effectFiles.map((file) => orNull(image(file, 'effects')));
  const [
    settled,
    settledNormals,
    settledSurfaces,
    [settledAtlas],
    settledPlanes,
    settledEffects,
    [settledOcclusion],
  ] = await Promise.all([
    Promise.allSettled(wanted),
    Promise.allSettled(wantedNormals),
    Promise.allSettled(wantedSurfaces),
    Promise.allSettled([wantedDecals]),
    Promise.allSettled(wantedPlanes),
    Promise.allSettled(wantedEffects),
    Promise.allSettled([wantedOcclusion]),
  ]);
  const all = [
    ...settled,
    ...settledNormals,
    ...settledSurfaces,
    settledAtlas,
    ...settledPlanes,
    ...settledEffects,
    settledOcclusion,
  ];
  const failed = all.find((result) => result.status === 'rejected');
  if (failed) {
    for (const result of all) if (result.status === 'fulfilled') result.value?.close();
    throw failed.reason;
  }
  const bitmap = (result: PromiseSettledResult<ImageBitmap | null>) =>
    result.status === 'fulfilled' ? result.value : null;
  const sets = settled.map(bitmap);
  const normals = settledNormals.map(bitmap);
  const surfaces = settledSurfaces.map(bitmap);
  const atlas = bitmap(settledAtlas);
  const shadingMap = bitmap(settledOcclusion);
  const planeMaps = new Map(planeFiles.map((file, i) => [file, bitmap(settledPlanes[i]!)]));
  const mapped = <Mapped extends { maps: string[] }>(sets: Mapped[]) =>
    sets.flatMap((set) => {
      const maps = set.maps.flatMap((file) => planeMaps.get(file) ?? []);
      return maps.length === set.maps.length ? [{ ...set, maps }] : [];
    });
  const planes = mapped(planeSets);
  const glows = mapped(glowSets);
  const shown = new Set([...planes, ...glows].flatMap((set) => set.maps));
  for (const map of planeMaps.values()) if (map && !shown.has(map)) map.close();
  const effectMaps = new Map(effectFiles.map((file, i) => [file, bitmap(settledEffects[i]!)]));
  const drawn = (set: EffectDraws<string>) =>
    set.layers.flatMap((layer) => {
      const maps = layer.maps.flatMap((file) => effectMaps.get(file) ?? []);
      return maps.length === layer.maps.length ? [{ ...layer, maps }] : [];
    });
  const effects = effectSets.map((set) => ({ ...set, layers: drawn(set) }));
  const smart = smartLights ? { ...smartLights, layers: drawn(smartLights) } : null;
  const lit = new Set(
    [...effects, ...(smart ? [smart] : [])].flatMap((set) =>
      set.layers.flatMap((layer) => layer.maps)
    )
  );
  for (const map of effectMaps.values()) if (map && !lit.has(map)) map.close();
  return {
    sets,
    surfaces,
    normals,
    colors,
    areaRuns: skins?.areas?.[hull ?? ''] ?? null,
    spins: skins?.spins?.[hull ?? ''] ?? null,
    moves: skins?.moves?.[hull ?? ''] ?? null,
    engines: skins?.engines?.[hull ?? ''] ?? [],
    lights: skins?.lights?.[hull ?? ''] ?? [],
    cones: skins?.cones?.[hull ?? ''] ?? [],
    decals: atlas && decalEntry ? { atlas, items: decalEntry.items } : null,
    planes,
    planeTints: planeTints ?? [],
    glows,
    glowTints: glowTints ?? [],
    effects,
    smartLights: smart,
    pointLights: skins?.pointLights?.[hull ?? '']?.[faction ?? ''],
    occlusion:
      shadingMap && shadedVertices !== null ? { map: shadingMap, vertices: shadedVertices } : null,
  };
}
