import hologramUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import type { Hologram } from '@eveshipfit/hologram';
import type { showShip } from './hologram/show';
import type { loadIdlePose, loadSkin } from './hologram/skin';

export interface HologramRuntime {
  hologram: Hologram;
  showShip: typeof showShip;
  loadSkin: typeof loadSkin;
  loadIdlePose: typeof loadIdlePose;
}

let loading: Promise<HologramRuntime> | null = null;

async function readDat(): Promise<Uint8Array> {
  const response = await fetch(hologramUrl);
  if (!response.ok) throw new Error(`hologram.dat: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function load(): Promise<HologramRuntime> {
  const [lib, show, skin, bytes] = await Promise.all([
    import('@eveshipfit/hologram'),
    import('./hologram/show'),
    import('./hologram/skin'),
    readDat(),
  ]);
  const hologram = await lib.loadHologram(
    { bytes },
    { baseUrl: `${window.location.origin}${import.meta.env.BASE_URL}hologram/` }
  );
  return {
    hologram,
    showShip: show.showShip,
    loadSkin: skin.loadSkin,
    loadIdlePose: skin.loadIdlePose,
  };
}

export function loadHologramRuntime(): Promise<HologramRuntime> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
