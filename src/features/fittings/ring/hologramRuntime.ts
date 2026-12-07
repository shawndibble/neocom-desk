import hologramUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import type { Hologram, showShip } from '@eveshipfit/hologram';

export interface HologramRuntime {
  hologram: Hologram;
  showShip: typeof showShip;
}

let loading: Promise<HologramRuntime> | null = null;

async function load(): Promise<HologramRuntime> {
  const lib = await import('@eveshipfit/hologram');
  const response = await fetch(hologramUrl);
  if (!response.ok) throw new Error(`hologram.dat: ${response.status}`);
  const hologram = await lib.loadHologram(
    { bytes: new Uint8Array(await response.arrayBuffer()) },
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
