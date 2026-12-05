import { describe, expect, it } from 'vitest';
import {
  parseResfileIndex,
  planShipSilhouettes,
  resfileIndexCdnPath,
  silhouetteResPath,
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
      'res:/dx9/model/ship/caldari/frigate/cf7/icons/cf7_t2a_isis.png,c7/c7_aa,aa,1,1',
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

  it('names each hull with an in-game silhouette after its SOF hull, sharing a file between hulls', () => {
    const plan = planShipSilhouettes(
      [602, 11379, 17619].map((typeID) => ({ typeID })),
      ccpTypes,
      graphics,
      index
    );
    expect(Object.fromEntries(plan.byType)).toEqual({
      602: 'cf6_t1',
      11379: 'cf7_t2a',
      17619: 'cf6_t1',
    });
    expect(Object.fromEntries(plan.files)).toEqual({
      cf6_t1: { cdnPath: 'b0/b06b_fb3e', md5: 'fb3e26035b3293e596b6e150837e64fb' },
      cf7_t2a: { cdnPath: 'c7/c7_aa', md5: 'aa' },
    });
    expect(plan.missing).toEqual([]);
  });

  it('lists a hull the client has no silhouette for, an unsafe hull name, and an unknown type as missing', () => {
    const plan = planShipSilhouettes(
      [{ typeID: 1 }, { typeID: 2 }, { typeID: 404 }],
      ccpTypes,
      graphics,
      index
    );
    expect(plan.byType.size).toBe(0);
    expect(plan.files.size).toBe(0);
    expect(plan.missing.map((s) => s.typeID)).toEqual([1, 2, 404]);
  });
});
