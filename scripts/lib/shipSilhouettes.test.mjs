import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseResfileIndex,
  planShipSilhouettes,
  resfileIndexCdnPath,
  silhouetteResPath,
  writeShipSilhouettes,
} from './shipSilhouettes.mjs';

const KESTREL_ROW =
  'res:/dx9/model/ship/caldari/frigate/cf6/icons/cf6_t1_isis.png,b0/b06b_fb3e,fb3e26035b3293e596b6e150837e64fb,9386,9279';

describe('silhouetteResPath', () => {
  it('joins the icon folder and the hull name', () => {
    expect(
      silhouetteResPath({
        iconFolder: 'res:/dx9/model/ship/caldari/frigate/cf6/icons',
        sofHullName: 'cf6_t1',
      })
    ).toBe('res:/dx9/model/ship/caldari/frigate/cf6/icons/cf6_t1_isis.png');
  });

  it('normalises backslashes, a trailing slash and case, as CCP writes some folders', () => {
    expect(
      silhouetteResPath({
        iconFolder: 'res:\\dx9\\model\\ship\\Gallente\\dreadnought\\gdn1\\icons\\',
        sofHullName: 'GDN1_fn',
      })
    ).toBe('res:/dx9/model/ship/gallente/dreadnought/gdn1/icons/gdn1_fn_isis.png');
  });

  it('is null without a folder or a hull name', () => {
    expect(silhouetteResPath({ sofHullName: 'cf6_t1' })).toBeNull();
    expect(silhouetteResPath({ iconFolder: 'res:/x/icons' })).toBeNull();
    expect(silhouetteResPath(undefined)).toBeNull();
  });
});

describe('parseResfileIndex', () => {
  it('keys each row by its lower-cased res path', () => {
    const index = parseResfileIndex(
      `${KESTREL_ROW.replace('cf6_t1', 'CF6_t1')}\r\nres:/a.txt,a9/a9,e6,1,1\n`
    );
    expect(index.get('res:/dx9/model/ship/caldari/frigate/cf6/icons/cf6_t1_isis.png')).toEqual({
      cdnPath: 'b0/b06b_fb3e',
      md5: 'fb3e26035b3293e596b6e150837e64fb',
    });
    expect(index.size).toBe(2);
  });
});

describe('resfileIndexCdnPath', () => {
  it('finds the resfile index among the client files', () => {
    const app = [
      'app:/bin64/CarbonMesh.dll,15/152f_f665,f665,554160,202317,33188',
      'app:/resfileindex.txt,1d/1d34_9c8c,9c8c,20884275,5334731,33188',
    ].join('\n');
    expect(resfileIndexCdnPath(app)).toBe('1d/1d34_9c8c');
  });

  it('throws when the client lists no resfile index', () => {
    expect(() => resfileIndexCdnPath('app:/bin64/x.dll,1/1,1,1,1,1')).toThrow(/resfileindex/);
  });
});

describe('planShipSilhouettes', () => {
  const index = parseResfileIndex(
    [
      KESTREL_ROW,
      'res:/dx9/model/ship/caldari/frigate/cf7/icons/cf7_t2a_isis.png,c7/c7_aa,aa11bb22cc,1,1',
    ].join('\n')
  );
  const graphics = [
    {
      _key: 313,
      iconFolder: 'res:/dx9/model/ship/caldari/frigate/cf6/icons',
      sofHullName: 'cf6_t1',
    },
    {
      _key: 1882,
      iconFolder: 'res:/dx9/model/ship/caldari/frigate/cf7/icons',
      sofHullName: 'cf7_t2a',
    },
    { _key: 9, iconFolder: 'res:/dx9/model/ship/x/icons', sofHullName: 'xx1_t1' },
    { _key: 10, iconFolder: 'res:/dx9/model/ship/x/icons', sofHullName: '../evil' },
  ];
  const ccpTypes = [
    { _key: 602, graphicID: 313 },
    { _key: 11379, graphicID: 1882 },
    { _key: 17619, graphicID: 313 },
    { _key: 1, graphicID: 9 },
    { _key: 2, graphicID: 10 },
  ];

  it('names each hull with an in-game silhouette by SOF hull and content, sharing a file between hulls', () => {
    const plan = planShipSilhouettes(
      [602, 11379, 17619].map((typeID) => ({ typeID, name: `hull ${typeID}` })),
      ccpTypes,
      graphics,
      index
    );
    expect(plan.ships).toEqual([
      { typeID: 602, name: 'hull 602', silhouette: 'cf6_t1.fb3e2603' },
      { typeID: 11379, name: 'hull 11379', silhouette: 'cf7_t2a.aa11bb22' },
      { typeID: 17619, name: 'hull 17619', silhouette: 'cf6_t1.fb3e2603' },
    ]);
    expect(Object.fromEntries(plan.files)).toEqual({
      'cf6_t1.fb3e2603': { cdnPath: 'b0/b06b_fb3e', md5: 'fb3e26035b3293e596b6e150837e64fb' },
      'cf7_t2a.aa11bb22': { cdnPath: 'c7/c7_aa', md5: 'aa11bb22cc' },
    });
    expect(plan.missing).toEqual([]);
  });

  it('leaves a hull the client has no silhouette for, an unsafe hull name, and an unknown type unchanged and missing', () => {
    const ships = [{ typeID: 1 }, { typeID: 2 }, { typeID: 404 }];
    const plan = planShipSilhouettes(ships, ccpTypes, graphics, index);
    expect(plan.ships).toEqual(ships);
    expect(plan.files.size).toBe(0);
    expect(plan.missing.map((s) => s.typeID)).toEqual([1, 2, 404]);
  });
});

describe('writeShipSilhouettes', () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('kestrel')]);
  const MD5 = createHash('md5').update(PNG).digest('hex');
  const KEPT = 'cf7_t1.0badf00d';
  const NEW = `cf6_t1.${MD5.slice(0, 8)}`;
  let outDir;

  function plan(files, covered = 2) {
    const ships = [{ typeID: 1 }, { typeID: 2 }];
    return { ships, files: new Map(files), missing: ships.slice(covered) };
  }

  beforeEach(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'silhouettes-'));
    await writeFile(join(outDir, `${KEPT}.png`), 'already baked');
    await writeFile(join(outDir, 'cf1_t1.deadbeef.png'), 'stale');
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(outDir, { recursive: true, force: true });
  });

  it('downloads a new file, gunzipped and MD5-checked, keeps one already baked, and removes a stale one', async () => {
    const fetchMock = vi.fn(async () => new Response(gzipSync(PNG)));
    vi.stubGlobal('fetch', fetchMock);
    await writeShipSilhouettes({
      plan: plan([
        [NEW, { cdnPath: 'b0/new', md5: MD5 }],
        [KEPT, { cdnPath: 'c7/kept', md5: '0badf00d' }],
      ]),
      outDir,
      userAgent: 'test',
      minShare: 0.95,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://resources.eveonline.com/b0/new');
    expect((await readdir(outDir)).sort()).toEqual([`${NEW}.png`, `${KEPT}.png`]);
    expect(await readFile(join(outDir, `${NEW}.png`))).toEqual(PNG);
    expect(await readFile(join(outDir, `${KEPT}.png`), 'utf8')).toBe('already baked');
  });

  it('refuses a file whose bytes do not match the index, and removes nothing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(PNG))
    );
    await expect(
      writeShipSilhouettes({
        plan: plan([[NEW, { cdnPath: 'b0/new', md5: '0'.repeat(32) }]]),
        outDir,
        userAgent: 'test',
        minShare: 0.95,
      })
    ).rejects.toThrow(/not the PNG/);
    expect((await readdir(outDir)).sort()).toEqual(['cf1_t1.deadbeef.png', `${KEPT}.png`]);
  });

  it('touches nothing when too few hulls have a silhouette, so a broken lookup cannot empty the folder', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      writeShipSilhouettes({ plan: plan([], 1), outDir, userAgent: 'test', minShare: 0.95 })
    ).rejects.toThrow(/Only 1 of 2/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await readdir(outDir)).sort()).toEqual(['cf1_t1.deadbeef.png', `${KEPT}.png`]);
  });
});
