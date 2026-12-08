import { beforeEach, describe, expect, it, vi } from 'vitest';

const colors = { primary: [1, 0, 0], secondary: [0, 1, 0], tertiary: [0, 0, 1] };
const index = {
  types: { '587': ['mf4_t1', 'minmatarbase'], '9': ['gone', 'minmatarbase'] },
  hulls: { mf4_t1: ['mf4.abc', null], gone: ['x.def'] },
  factions: { minmatarbase: colors },
};
const fetchMock = vi.fn();

function json(body: unknown, type = 'application/json') {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': type }),
    json: async () => body,
  };
}

async function freshSkin() {
  vi.resetModules();
  return import('./skin');
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close() {} }))
  );
});

describe('loadSkin', () => {
  it('loads each set of a type once, and leaves a part without a set empty', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.colors).toEqual(colors);
    expect(skin?.sets[0]).not.toBeNull();
    expect(skin?.sets[1]).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://data.neocomdesk.com/hologram-skins/sets/mf4.abc.webp'
    );
  });

  it("loads a part's own normal map beside its set, and goes without it when it fails", async () => {
    const withNormals = { ...index, normals: { 'mf4.abc': 'mf4.abc.n' } };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withNormals);
      if (url.endsWith('mf4.abc.n.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.sets[0]).not.toBeNull();
    expect(skin?.normals).toEqual([null, null]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://data.neocomdesk.com/hologram-skins/sets/mf4.abc.n.webp'
    );
  });

  it('gives a hull its spotlight cones and has none for a hull without', async () => {
    const cones = [[0.1, 0.2, 1, 0.2, 0.05, 0.2, 0]];
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json')
        ? json({ ...index, cones: { mf4_t1: cones } })
        : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.cones).toEqual(cones);
    expect((await loadSkin(9, 1, new AbortController().signal))?.cones).toEqual([]);
  });

  it("loads a hull's decal atlas with its boxes, and goes without it when it fails", async () => {
    const items = [{ rows: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], axis: [1, 0, 0] }];
    const withDecals = {
      ...index,
      decals: { mf4_t1__minmatarbase: { file: 'mf4_t1__minmatarbase.abc', items } },
    };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withDecals) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.decals?.items).toEqual(items);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://data.neocomdesk.com/hologram-skins/decals/mf4_t1__minmatarbase.abc.webp'
    );

    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withDecals);
      if (url.includes('/decals/')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const failed = await (await freshSkin()).loadSkin(587, 2, new AbortController().signal);
    expect(failed?.sets[0]).not.toBeNull();
    expect(failed?.decals).toBeNull();
  });

  it('is null for a type with no skin, or a hull whose parts do not match', async () => {
    fetchMock.mockResolvedValue(json(index));
    const { loadSkin } = await freshSkin();
    const signal = new AbortController().signal;
    expect(await loadSkin(1, 2, signal)).toBeNull();
    expect(await loadSkin(587, 3, signal)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is null where no skins are hosted, even when the page falls back to HTML', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, headers: new Headers() });
    const missing = await freshSkin();
    expect(await missing.loadSkin(587, 2, new AbortController().signal)).toBeNull();

    fetchMock.mockResolvedValueOnce(json('<html>', 'text/html'));
    const fallback = await freshSkin();
    expect(await fallback.loadSkin(587, 2, new AbortController().signal)).toBeNull();
  });

  it('asks again after the index failed to load', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers() })
      .mockResolvedValue(json(index));
    const { loadSkin } = await freshSkin();
    const signal = new AbortController().signal;
    await expect(loadSkin(1, 2, signal)).rejects.toThrow('skins.json: 503');
    expect(await loadSkin(1, 2, signal)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
