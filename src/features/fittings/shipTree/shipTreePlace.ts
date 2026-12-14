import { readLocal, writeLocal } from '@/lib/safeLocalStorage';
import { MAX_ZOOM, MIN_ZOOM, type CameraPlace } from './mapCamera';

const FACTION_KEY = 'shipTreeFaction';
const CAMERA_KEY = 'shipTreeCamera';

export interface ShipTreeCamera extends CameraPlace {
  factionID: number;
}

export function readShipTreeFaction(): number | null {
  const id = Number(readLocal(FACTION_KEY));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function writeShipTreeFaction(factionID: number): void {
  writeLocal(FACTION_KEY, String(factionID));
}

export function readShipTreeCamera(): ShipTreeCamera | null {
  try {
    const stored = JSON.parse(readLocal(CAMERA_KEY) ?? 'null') as ShipTreeCamera | null;
    const numbers = [stored?.factionID, stored?.cx, stored?.cy, stored?.zoom];
    if (!stored || !numbers.every((n) => Number.isFinite(n))) return null;
    return { ...stored, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, stored.zoom)) };
  } catch {
    return null;
  }
}

export function writeShipTreeCamera(camera: ShipTreeCamera): void {
  writeLocal(CAMERA_KEY, JSON.stringify(camera));
}
