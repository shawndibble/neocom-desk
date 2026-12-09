import { describe, expect, it } from 'vitest';
import {
  canHide,
  parseHiddenNav,
  parseNavColors,
  parseRecentNav,
  pushRecentNav,
  recentNavFor,
  viewPathFor,
} from './navRail';

describe('viewPathFor', () => {
  it('is the deepest destination a path falls under', () => {
    expect(viewPathFor('/market/orders')).toBe('/market/orders');
    expect(viewPathFor('/wallet/lp-store/1000125')).toBe('/wallet/lp-store');
    expect(viewPathFor('/industry/plans/7')).toBe('/industry/plans');
    expect(viewPathFor('/alerts')).toBe('/alerts');
  });

  it('files a Build Group under Build Plans', () => {
    expect(viewPathFor('/industry/groups/g1')).toBe('/industry/plans');
    expect(canHide('/industry/groups')).toBe(false);
  });

  it('is null off the nav', () => {
    expect(viewPathFor('/login')).toBeNull();
  });
});

describe('canHide', () => {
  it('lets a pilot hide an ordinary page or a view', () => {
    expect(canHide('/mining')).toBe(true);
    expect(canHide('/industry/logs')).toBe(true);
  });

  it('never hides the pages that are the only way to something', () => {
    for (const path of ['/settings', '/characters', '/help']) {
      expect(canHide(path)).toBe(false);
    }
  });

  it('lets a pilot hide each Corp page on its own', () => {
    for (const path of [
      '/corp',
      '/corp/members',
      '/corp/wallet',
      '/corp/assets',
      '/corp/structures',
      '/corp/moons',
      '/corp/srp',
      '/corp/vetting',
    ]) {
      expect(canHide(path)).toBe(true);
    }
  });
});

describe('parseHiddenNav', () => {
  it('keeps known, hideable paths once each, in nav order', () => {
    expect(parseHiddenNav(['/planetary-industry', '/mining', '/mining'])).toEqual([
      '/mining',
      '/planetary-industry',
    ]);
  });

  it('drops what cannot be hidden, but keeps a path from a newer build so it stays hidden there', () => {
    expect(parseHiddenNav(['/settings', '/newer-page', 42, '/mining'])).toEqual([
      '/mining',
      '/newer-page',
    ]);
  });

  it('rejects a value that is not a list', () => {
    expect(parseHiddenNav('mining')).toBeNull();
    expect(parseHiddenNav(null)).toBeNull();
  });
});

describe('recent views', () => {
  it('puts the newest view first and never lists one twice', () => {
    let recent: string[] = [];
    recent = pushRecentNav(recent, '/market/orders');
    recent = pushRecentNav(recent, '/travel/pilot');
    recent = pushRecentNav(recent, '/market/orders');
    expect(recent).toEqual(['/market/orders', '/travel/pilot']);
  });

  it('keeps a short list', () => {
    let recent: string[] = [];
    for (const path of ['/alerts', '/mail', '/assets', '/wallet/journal', '/travel/pilot']) {
      recent = pushRecentNav(recent, path);
    }
    expect(recent).toEqual(['/travel/pilot', '/wallet/journal', '/assets', '/mail']);
  });

  it('shows the three newest other than the one you are on', () => {
    const recent = ['/market/orders', '/travel/pilot', '/assets', '/mail'];
    expect(recentNavFor(recent, '/market/orders')).toEqual(['/travel/pilot', '/assets', '/mail']);
    expect(recentNavFor(recent, '/alerts')).toEqual(['/market/orders', '/travel/pilot', '/assets']);
  });

  it('parses only known view paths from storage', () => {
    expect(parseRecentNav(['/market/orders', '/nowhere', 7])).toEqual(['/market/orders']);
    expect(parseRecentNav({})).toBeNull();
  });
});

describe('parseNavColors', () => {
  it('keeps a known swatch on a nav page', () => {
    expect(parseNavColors({ '/market': 'teal', '/skills': 'pink' })).toEqual({
      '/market': 'teal',
      '/skills': 'pink',
    });
  });

  it('drops unknown swatches and non-string values, and keeps a page this build does not know', () => {
    expect(
      parseNavColors({
        '/future-page': 'teal',
        '/market': 'chartreuse',
        '/skills': 4,
      })
    ).toEqual({ '/future-page': 'teal' });
  });

  it('is null for anything that is not a plain object', () => {
    expect(parseNavColors(null)).toBeNull();
    expect(parseNavColors(['/market'])).toBeNull();
    expect(parseNavColors('teal')).toBeNull();
  });
});
