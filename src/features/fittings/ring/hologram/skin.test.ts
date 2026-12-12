import { beforeEach, describe, expect, it, vi } from 'vitest';

const colors = { glow: [1, 0, 0], materials: [] };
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

const smartLayer = (maps: unknown[]) => ({
  mesh: 0,
  first: 0,
  count: 6,
  facing: 1,
  twoSided: 0,
  clamp: 0,
  maps,
  frame: [],
  color: [],
  fresnel: [],
  transforms: [],
  scrolls: [],
});

describe('loadIdlePose', () => {
  it('gives the parts and the lights of the hull from the index alone', async () => {
    const moves = { unit: 0.01, bones: [], vertices: [] };
    const spins = { bones: [[0, 0, 0, 0, 0, 1, 0.5]], vertices: [0, 3, 1, 2] };
    const posed = {
      ...index,
      moves: { mf4_t1: moves },
      spins: { mf4_t1: spins },
      lights: { mf4_t1: [[0, 0, 0, 1, 0, 0, 0]] },
    };
    fetchMock.mockImplementation(async () => json(posed));
    const { loadIdlePose } = await freshSkin();
    expect(await loadIdlePose(587)).toEqual({
      moves,
      spins,
      lights: posed.lights.mf4_t1,
      engines: [],
      cones: [],
    });
    expect(await loadIdlePose(9)).toEqual({
      moves: null,
      spins: null,
      lights: [],
      engines: [],
      cones: [],
    });
    expect(await loadIdlePose(1)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('loadStances', () => {
  it('fetches the stance file the index names for the hull, and nothing for a hull without one', async () => {
    const entry = { bones: [1] };
    fetchMock.mockImplementation(async (url: string) =>
      json(url.endsWith('skins.json') ? { ...index, stances: { mf4_t1: 'mf4_t1.ab' } } : entry)
    );
    const { loadStances } = await freshSkin();
    const signal = new AbortController().signal;
    expect(await loadStances(587, signal)).toEqual(entry);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/stances\/mf4_t1\.ab\.json$/),
      {
        signal,
      }
    );
    expect(await loadStances(9, signal)).toBeNull();
  });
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
      'https://data.neocomdesk.com/hologram-skins/v3/sets/mf4.abc.webp'
    );
  });

  it('gives the areas of the hull, and none for a hull that lists none', async () => {
    const withAreas = { ...index, areas: { mf4_t1: [[0, 2, 1, 1], []] } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withAreas) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.areaRuns).toEqual([
      [0, 2, 1, 1],
      [],
    ]);
    expect((await loadSkin(9, 1, new AbortController().signal))?.areaRuns).toBeNull();
  });

  it('gives the turning parts of the hull, and none for a hull that lists none', async () => {
    const spins = { bones: [[0, 0, 0, 0, 0, 1, 0.5]], vertices: [0, 3, 1, 2] };
    const withSpins = { ...index, spins: { mf4_t1: spins } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withSpins) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.spins).toEqual(spins);
    expect((await loadSkin(9, 1, new AbortController().signal))?.spins).toBeNull();
  });

  it('gives the keyed parts of the hull, and none for a hull that lists none', async () => {
    const moves = {
      unit: 0.01,
      bones: [[0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0]],
      vertices: [0, 5],
    };
    const withMoves = { ...index, moves: { mf4_t1: moves } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withMoves) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.moves).toEqual(moves);
    expect((await loadSkin(9, 1, new AbortController().signal))?.moves).toBeNull();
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
      'https://data.neocomdesk.com/hologram-skins/v3/sets/mf4.abc.n.webp'
    );
  });

  it("loads a part's surface map beside its set, and goes without it when it fails", async () => {
    const withSurfaces = { ...index, surfaces: { 'mf4.abc': 'mf4.abc.s' } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withSurfaces) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.surfaces[0]).not.toBeNull();
    expect(skin?.surfaces[1]).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://data.neocomdesk.com/hologram-skins/v3/sets/mf4.abc.s.webp'
    );
  });

  it("takes the sets a faction has of its own for a hull before the hull's plain ones", async () => {
    const own = { ...index, hulls: { ...index.hulls, mf4_t1__minmatarbase: ['own.abc', null] } };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(own) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    await loadSkin(587, 2, new AbortController().signal);
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).toContain('https://data.neocomdesk.com/hologram-skins/v3/sets/own.abc.webp');
    expect(urls).not.toContain('https://data.neocomdesk.com/hologram-skins/v3/sets/mf4.abc.webp');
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
      'https://data.neocomdesk.com/hologram-skins/v3/decals/mf4_t1__minmatarbase.abc.webp'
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

  it("loads a hull's recess shading with the vertices it was made for, and goes without it when it fails or is misshapen", async () => {
    const shaded = { mf4_t1: { file: 'mf4_t1.aa', vertices: 120 }, gone: { file: 7 } };
    const withOcclusion = { ...index, occlusion: shaded };
    let failing = false;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withOcclusion);
      if (failing && url.includes('/occlusion/')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.occlusion?.vertices).toBe(120);
    expect(skin?.occlusion?.map).toBeDefined();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      'https://data.neocomdesk.com/hologram-skins/v3/occlusion/mf4_t1.aa.webp'
    );
    expect((await loadSkin(9, 1, new AbortController().signal))?.occlusion).toBeNull();
    failing = true;
    const without = await loadSkin(587, 2, new AbortController().signal);
    expect(without?.sets[0]).not.toBeNull();
    expect(without?.occlusion).toBeNull();
  });

  it('draws recess shading only when it was made for the hull and the device can hold it', async () => {
    const { recessShading } = await freshSkin();
    const map = { width: 256, height: 40 } as ImageBitmap;
    const occlusion = { map, vertices: 10000 };
    expect(recessShading(occlusion, 10000, 4096)).toBe(map);
    expect(recessShading(occlusion, 9999, 4096)).toBeNull();
    expect(recessShading(occlusion, 10000, 32)).toBeNull();
    expect(recessShading({ map, vertices: 20000 }, 20000, 4096)).toBeNull();
    expect(recessShading(null, 10000, 4096)).toBeNull();
  });

  it('has no recess shading for skins built before it', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    expect((await loadSkin(587, 2, new AbortController().signal))?.occlusion).toBeNull();
  });

  it("loads a hull's plane sets with each texture once, tinted for the faction", async () => {
    const field = {
      maps: ['caustics.aa', 'caustics.aa', 'soft.bb'],
      haze: 0,
      atlas: 1,
      items: [[1]],
    };
    const haze = { maps: ['dirt.cc', 'white.dd', 'spot.ee'], haze: 1, atlas: 1, items: [[2]] };
    const tints = [[0.25, 0.4, 0.35]];
    const withPlanes = {
      ...index,
      planes: { mf4_t1: [field, haze], gone: [field] },
      planeTints: { mf4_t1__minmatarbase: tints },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withPlanes);
      if (url.endsWith('spot.ee.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const closed = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: closed }))
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.planeTints).toEqual(tints);
    expect(skin?.planes).toHaveLength(1);
    expect(skin?.planes[0]).toMatchObject({ haze: 0, atlas: 1, items: [[1]] });
    expect(skin?.planes[0]?.maps).toHaveLength(3);
    expect(skin?.planes[0]?.maps[0]).toBe(skin?.planes[0]?.maps[1]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/planes/caustics.aa.webp'))).toHaveLength(1);
    expect(closed).toHaveBeenCalledTimes(2);

    const untinted = await loadSkin(9, 1, new AbortController().signal);
    expect(untinted?.planes).toEqual([]);
    expect(untinted?.planeTints).toEqual([]);
  });

  it("loads a hull's glow decals from the plane textures, sharing one with a plane set, coloured for the faction", async () => {
    const field = { maps: ['white.dd', 'white.dd', 'soft.bb'], haze: 0, atlas: 1, items: [[1]] };
    const rings = { maps: ['dashes.aa', 'pulse.bb'], items: [[1], [2]] };
    const bar = { maps: ['bar.cc', 'white.dd'], items: [[3]] };
    const lost = { maps: ['bar.cc', 'gone.ee'], items: [[4]] };
    const tints = [[0.1, 0.2, 0.3]];
    const withGlows = {
      ...index,
      planes: { mf4_t1: [field] },
      planeTints: { mf4_t1__minmatarbase: [[1, 1, 1]] },
      glows: { mf4_t1: [rings, bar, lost], gone: [rings] },
      glowTints: { mf4_t1__minmatarbase: tints },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withGlows);
      if (url.endsWith('gone.ee.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinBitmaps } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.glowTints).toEqual(tints);
    expect(skin?.glows.map((set) => set.items)).toEqual([[[1], [2]], [[3]]]);
    expect(skin?.glows[1]?.maps[1]).toBe(skin?.planes[0]?.maps[0]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/planes/white.dd.webp'))).toHaveLength(1);
    expect(urls).toContain('https://data.neocomdesk.com/hologram-skins/v3/planes/dashes.aa.webp');
    expect(skinBitmaps(skin!)).toEqual(expect.arrayContaining(skin!.glows[0]!.maps));

    const uncoloured = await loadSkin(9, 1, new AbortController().signal);
    expect(uncoloured?.glows).toEqual([]);
    expect(uncoloured?.glowTints).toEqual([]);
  });

  it('has no glow decals for skins built before them', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.glows).toEqual([]);
    expect(skin?.glowTints).toEqual([]);
  });

  it('has no planes for skins built before plane sets', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(index) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.planes).toEqual([]);
  });

  it('loads the effects of the groups the faction shows, each texture once', async () => {
    const layer = (maps: string[]) => ({ mesh: 0, maps });
    const shown = {
      group: 'fx',
      meshes: [],
      flares: [[1]],
      layers: [layer(['a.11', 'a.11', 'm.22']), layer(['a.11', 'gone.33'])],
    };
    const hidden = { group: 'event', meshes: [], flares: [], layers: [layer(['e.44'])] };
    const withEffects = {
      ...index,
      effects: {
        hulls: { mf4_t1: [shown, hidden], gone: [shown] },
        groups: { minmatarbase: ['primary', 'fx'] },
      },
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('skins.json')) return json(withEffects);
      if (url.endsWith('gone.33.webp')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob() };
    });
    const { loadSkin, skinBitmaps } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.effects).toHaveLength(1);
    expect(skin?.effects[0]).toMatchObject({ group: 'fx', flares: [[1]] });
    expect(skin?.effects[0]?.layers).toHaveLength(1);
    const maps = skin?.effects[0]?.layers[0]?.maps ?? [];
    expect(maps).toHaveLength(3);
    expect(maps[0]).toBe(maps[1]);
    expect(skinBitmaps(skin!)).toContain(maps[2]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/effects/a.11.webp'))).toHaveLength(1);
    expect(urls.some((url) => url.includes('e.44'))).toBe(false);
  });

  it('adds the smart lights of the hull in the faction, after its effects', async () => {
    const lights = { meshes: [], flares: [[2]], layers: [smartLayer(['s.55'])] };
    const withLights = {
      ...index,
      effects: {
        hulls: { mf4_t1: [{ group: 'fx', meshes: [], flares: [[1]], layers: [] }] },
        groups: { minmatarbase: ['fx'] },
      },
      smartLights: {
        mf4_t1: { minmatarbase: lights, other: lights },
        gone: { minmatarbase: lights },
      },
    };
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('skins.json') ? json(withLights) : { ok: true, blob: async () => new Blob() }
    );
    const { loadSkin, skinBitmaps, skinEffects } = await freshSkin();
    const skin = await loadSkin(587, 2, new AbortController().signal);
    expect(skin?.effects.map((set) => set.flares)).toEqual([[[1]]]);
    expect(skin?.smartLights?.flares).toEqual([[2]]);
    expect(skin?.smartLights?.layers).toHaveLength(1);
    expect(skinEffects(skin!).map((set) => set.flares)).toEqual([[[1]], [[2]]]);
    expect(skinBitmaps(skin!)).toContain(skin?.smartLights?.layers[0]?.maps[0]);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/effects/s.55.webp'))).toHaveLength(1);
  });

  it('ignores smart lights that are not an effect set, and fetches nothing for them', async () => {
    const good = { meshes: [], flares: [[2]], layers: [smartLayer(['s.55'])] };
    for (const lights of [
      { ...good, flares: 'none' },
      { ...good, flares: [2] },
      { ...good, layers: [{ mesh: 0, maps: ['s.55'] }] },
      { ...good, layers: [{ ...smartLayer(['s.55']), maps: [5] }] },
      { ...good, meshes: [{ vertices: [0] }] },
      [good],
      'lights',
    ]) {
      fetchMock.mockClear();
      fetchMock.mockImplementation(async (url: string) =>
        url.endsWith('skins.json')
          ? json({ ...index, smartLights: { mf4_t1: { minmatarbase: lights } } })
          : { ok: true, blob: async () => new Blob() }
      );
      const { loadSkin, skinEffects } = await freshSkin();
      const skin = await loadSkin(587, 2, new AbortController().signal);
      expect(skin?.smartLights).toBeNull();
      expect(skinEffects(skin!)).toEqual([]);
      expect(fetchMock.mock.calls.some(([url]) => (url as string).includes('s.55'))).toBe(false);
    }
  });

  it('has no effects for skins built before them, or a faction that shows none', async () => {
    const unshown = {
      ...index,
      effects: { hulls: { mf4_t1: [{ group: 'fx', layers: [] }] }, groups: {} },
    };
    for (const served of [index, unshown]) {
      fetchMock.mockImplementation(async (url: string) =>
        url.endsWith('skins.json') ? json(served) : { ok: true, blob: async () => new Blob() }
      );
      const { loadSkin } = await freshSkin();
      expect((await loadSkin(587, 2, new AbortController().signal))?.effects).toEqual([]);
    }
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
