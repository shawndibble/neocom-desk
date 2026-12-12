// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLOGRAM_SKINS_URL } from './hologram/skinsUrl';

const fetchIndex = vi.fn();
const INDEX = {
  types: { 587: 'mf4_t1' },
  hulls: { mf4_t1: { mesh: 'mf4_t1.abcd1234', normalMaps: ['mf4_ngm-123456.0011aabb'] } },
};

async function freshRuntime() {
  vi.resetModules();
  return import('./hologramRuntime');
}

function indexResponse(ok = true) {
  return { ok, status: ok ? 200 : 503, json: async () => INDEX };
}

beforeEach(() => {
  fetchIndex.mockReset();
  vi.stubGlobal('fetch', fetchIndex);
});

describe('loadHologramRuntime', () => {
  it('shares one load between callers and finds a ship by type', async () => {
    fetchIndex.mockResolvedValue(indexResponse());
    const { loadHologramRuntime } = await freshRuntime();
    const [a, b] = await Promise.all([loadHologramRuntime(), loadHologramRuntime()]);
    expect(a).toBe(b);
    expect(fetchIndex).toHaveBeenCalledTimes(1);
    expect(fetchIndex).toHaveBeenCalledWith(`${HOLOGRAM_SKINS_URL}ships.json`);
    expect(a.hologram.ship(587)).toEqual({
      mesh: `${HOLOGRAM_SKINS_URL}hulls/mf4_t1.abcd1234.hull`,
      normalMaps: [`${HOLOGRAM_SKINS_URL}normals/mf4_ngm-123456.0011aabb.webp`],
    });
    expect(a.hologram.ship(1)).toBeUndefined();
  });

  it('tries again on the next call after a failed load', async () => {
    fetchIndex.mockResolvedValueOnce(indexResponse(false)).mockResolvedValue(indexResponse());
    const { loadHologramRuntime } = await freshRuntime();
    await expect(loadHologramRuntime()).rejects.toThrow('ships.json: 503');
    await expect(loadHologramRuntime()).resolves.toMatchObject({
      showShip: expect.any(Function),
      loadSkin: expect.any(Function),
      loadIdlePose: expect.any(Function),
    });
    expect(fetchIndex).toHaveBeenCalledTimes(2);
  });
});
