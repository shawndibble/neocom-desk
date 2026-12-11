import type { Hologram, Hull } from '@eveshipfit/hologram';
import { unpackHull } from '@eveshipfit/hologram';
import { dropFloatingPieces, type ShownHull } from './floatingPieces';
export interface Files {
  hull: ShownHull;
  whole: Hull;
  normalMaps: ImageBitmap[];
  nebula: ImageBitmap[];
  grid: ImageBitmap;
}
export async function loadFiles(
  hologram: Hologram,
  typeId: number,
  signal: AbortSignal
): Promise<Files> {
  const ship = hologram.ship(typeId);
  if (ship === undefined) throw new Error(`No hologram for type ${typeId}`);
  const backdrop = hologram.backdrop();
  const load = async (url: string) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response;
  };
  const bitmaps: ImageBitmap[] = [];
  let failed = false;
  const loadImage = async (url: string) => {
    const bitmap = await createImageBitmap(await (await load(url)).blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    if (failed) bitmap.close();
    else bitmaps.push(bitmap);
    return bitmap;
  };
  const loadHull = async () => {
    const packed = (await load(ship.mesh)).body!.pipeThrough(new DecompressionStream('gzip'));
    return unpackHull(await new Response(packed).arrayBuffer());
  };
  try {
    const [whole, normalMaps, nebula, grid] = await Promise.all([
      loadHull(),
      Promise.all(ship.normalMaps.map(loadImage)),
      Promise.all(backdrop.nebula.map(loadImage)),
      loadImage(backdrop.grid),
    ]);
    return { hull: dropFloatingPieces(whole), whole, normalMaps, nebula, grid };
  } catch (error) {
    failed = true;
    for (const bitmap of bitmaps) bitmap.close();
    throw error;
  }
}
