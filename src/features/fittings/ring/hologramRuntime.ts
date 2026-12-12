import { fetchShipIndex, readHologram, type Hologram } from './hologram/ships';
import type { showShip } from './hologram/show';
import type { loadIdlePose, loadSkin, loadStances } from './hologram/skin';

export interface HologramRuntime {
  hologram: Hologram;
  showShip: typeof showShip;
  loadSkin: typeof loadSkin;
  loadIdlePose: typeof loadIdlePose;
  loadStances: typeof loadStances;
}

let loading: Promise<HologramRuntime> | null = null;

async function load(): Promise<HologramRuntime> {
  const [show, skin, index] = await Promise.all([
    import('./hologram/show'),
    import('./hologram/skin'),
    fetchShipIndex(),
  ]);
  return {
    hologram: readHologram(index),
    showShip: show.showShip,
    loadSkin: skin.loadSkin,
    loadIdlePose: skin.loadIdlePose,
    loadStances: skin.loadStances,
  };
}

export function loadHologramRuntime(): Promise<HologramRuntime> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
