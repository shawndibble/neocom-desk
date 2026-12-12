// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadHologram = vi.fn();
const fetchDat = vi.fn();

async function freshRuntime() {
  vi.resetModules();
  vi.doMock('@eveshipfit/hologram', () => ({ loadHologram }));
  vi.doMock('@eveshipfit/hologram/dist/hologram.dat?url', () => ({ default: '/assets/h.dat' }));
  return import('./hologramRuntime');
}

function datResponse(ok = true) {
  return { ok, status: ok ? 200 : 503, arrayBuffer: async () => new Uint8Array([1, 2]).buffer };
}

beforeEach(() => {
  loadHologram.mockReset().mockResolvedValue({ typeIds: () => [] });
  fetchDat.mockReset();
  vi.stubGlobal('fetch', fetchDat);
});

describe('loadHologramRuntime', () => {
  it('shares one load between callers and serves the hulls from /hologram/', async () => {
    fetchDat.mockResolvedValue(datResponse());
    const { loadHologramRuntime } = await freshRuntime();
    const [a, b] = await Promise.all([loadHologramRuntime(), loadHologramRuntime()]);
    expect(a).toBe(b);
    expect(fetchDat).toHaveBeenCalledTimes(1);
    expect(loadHologram).toHaveBeenCalledWith(
      { bytes: new Uint8Array([1, 2]) },
      { baseUrl: `${window.location.origin}/hologram/` }
    );
  });

  it('tries again on the next call after a failed load', async () => {
    fetchDat.mockResolvedValueOnce(datResponse(false)).mockResolvedValue(datResponse());
    const { loadHologramRuntime } = await freshRuntime();
    await expect(loadHologramRuntime()).rejects.toThrow('hologram.dat: 503');
    await expect(loadHologramRuntime()).resolves.toMatchObject({
      showShip: expect.any(Function),
      loadSkin: expect.any(Function),
      loadIdlePose: expect.any(Function),
    });
    expect(fetchDat).toHaveBeenCalledTimes(2);
  });
});
