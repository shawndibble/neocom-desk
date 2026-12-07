import hologramUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import type { Hologram, showShip } from '@eveshipfit/hologram';

export interface HologramRuntime {
  hologram: Hologram;
  showShip: typeof showShip;
}

let loading: Promise<HologramRuntime> | null = null;

async function readDat(): Promise<Uint8Array> {
  const response = await fetch(hologramUrl);
  if (!response.ok) throw new Error(`hologram.dat: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function load(): Promise<HologramRuntime> {
  const [lib, bytes] = await Promise.all([import('@eveshipfit/hologram'), readDat()]);
  const hologram = await lib.loadHologram(
    { bytes },
    { baseUrl: `${window.location.origin}${import.meta.env.BASE_URL}hologram/` }
  );
  return { hologram, showShip: lib.showShip };
}

export function loadHologramRuntime(): Promise<HologramRuntime> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
