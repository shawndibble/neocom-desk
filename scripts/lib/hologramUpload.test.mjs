import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { contentTypeOf, skinFiles } from './hologramUpload.mjs';

let dir;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'skin-upload-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function put(folder, name) {
  await mkdir(join(dir, folder), { recursive: true });
  await writeFile(join(dir, folder, name), '');
}

describe('skinFiles', () => {
  it('lists the hulls, their normal maps, the SKIN paints and the images of the skin folders, and nothing else', async () => {
    await put('hulls', 'mf4_t1.ff.hull');
    await put('normals', 'mf4_ngm-123456.aa.webp');
    await put('sets', 'hull.aa.webp');
    await put('sets', 'notes.txt');
    await put('decals', 'hull__faction.bb.webp');
    await put('planes', 'caustics-fa02c0.cc.webp');
    await put('effects', 'lightning-cb914d.dd.webp');
    await put('occlusion', 'hull.ee.webp');
    await put('stances', 'ade3_t3.ab.json');
    await put('warps', 'oreba1_t1.cd.json');
    await put('turrets', 'index.ef.json');
    await put('turrets', 'auto_200mm_t1.fa.hull');
    await put('paints', 'megathron_tash_murkon.ba.json');
    await put('other', 'stray.webp');
    expect(await skinFiles(dir)).toEqual([
      'sets/hull.aa.webp',
      'decals/hull__faction.bb.webp',
      'planes/caustics-fa02c0.cc.webp',
      'effects/lightning-cb914d.dd.webp',
      'occlusion/hull.ee.webp',
      'hulls/mf4_t1.ff.hull',
      'normals/mf4_ngm-123456.aa.webp',
      'stances/ade3_t3.ab.json',
      'warps/oreba1_t1.cd.json',
      'turrets/auto_200mm_t1.fa.hull',
      'turrets/index.ef.json',
      'paints/megathron_tash_murkon.ba.json',
    ]);
  });

  it('goes without decals and planes for a build that has none', async () => {
    await put('sets', 'hull.aa.webp');
    expect(await skinFiles(dir)).toEqual(['sets/hull.aa.webp']);
  });

  it('fails for a folder that is not a skin build', async () => {
    await expect(skinFiles(dir)).rejects.toThrow();
  });
});

describe('contentTypeOf', () => {
  it('serves each uploaded file as what it is', () => {
    expect(contentTypeOf('hulls/a.ff.hull')).toBe('application/octet-stream');
    expect(contentTypeOf('sets/a.aa.webp')).toBe('image/webp');
    expect(contentTypeOf('stances/a.ab.json')).toBe('application/json');
  });
});
