import { describe, expect, it } from 'vitest';
import { publicMapLink } from './mapLink';

describe('publicMapLink', () => {
  it('carries layer, system, region and 3D view, never follow', () => {
    expect(
      publicMapLink('https://x.test', { colorBy: 'sov', system: 5, region: 7, view: '3d' })
    ).toBe('https://x.test/share/map?colorBy=sov&system=5&region=7&view=3d');
  });

  it('leaves out an unset system, region and the flat view', () => {
    expect(
      publicMapLink('https://x.test/app', {
        colorBy: 'security',
        system: null,
        region: null,
        view: '2d',
      })
    ).toBe('https://x.test/app/share/map?colorBy=security');
  });

  it('carries a marked area and its radius when it is not the default', () => {
    const base = { colorBy: 'npcKills', system: null, region: null, view: '2d' };
    expect(publicMapLink('https://x.test', { ...base, area: { centreId: 9, radius: 3 } })).toBe(
      'https://x.test/share/map?colorBy=npcKills&area=9&areaJumps=3'
    );
    expect(publicMapLink('https://x.test', { ...base, area: { centreId: 9, radius: 2 } })).toBe(
      'https://x.test/share/map?colorBy=npcKills&area=9'
    );
  });
});
