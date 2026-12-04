import { HOUR_MS } from '@/lib/age';

export const METENOX_TYPE_ID = 81826;

export const MAGMATIC_GAS_TYPE_ID = 81143;

export const METENOX_GAS_PER_HOUR = 200;

export const MAGMATIC_GAS_VOLUME_M3 = 0.01;

const FUEL_BAY_FLAG = 'StructureFuel';

export interface GasBayAsset {
  type_id: number;
  quantity: number;
  location_id: number;
  location_flag: string;
}

export function gasBays(assets: readonly GasBayAsset[]): Map<number, number> {
  const bays = new Map<number, number>();
  for (const asset of assets) {
    if (asset.location_flag !== FUEL_BAY_FLAG || asset.type_id !== MAGMATIC_GAS_TYPE_ID) continue;
    bays.set(asset.location_id, (bays.get(asset.location_id) ?? 0) + asset.quantity);
  }
  return bays;
}

export function gasExpiresMs(gas: number | null, readAtMs: number | null): number | null {
  return gas === null || readAtMs === null
    ? null
    : readAtMs + (gas / METENOX_GAS_PER_HOUR) * HOUR_MS;
}

export interface GasPlanInput {
  gas: number | null;
  readAtMs: number | null;
  untilMs: number;
}

export function gasPlan({ gas, readAtMs, untilMs }: GasPlanInput): { needed: number | null } {
  const expiresMs = gasExpiresMs(gas, readAtMs);
  if (expiresMs === null) return { needed: null };
  const hours = (untilMs - expiresMs) / HOUR_MS;
  return { needed: Math.max(0, Math.ceil(hours * METENOX_GAS_PER_HOUR - 1e-9)) + 0 };
}
