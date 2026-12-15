import { describe, expect, it } from 'vitest';
import {
  entityInfoHref,
  entityInfoNavigation,
  infoDepth,
  formatEntityInfo,
  infoTabHref,
  parseEntityInfo,
  parseInfoTab,
  withoutEntityInfo,
} from './entityInfo';

describe('formatEntityInfo', () => {
  it('writes kind-id', () => {
    expect(formatEntityInfo({ kind: 'character', id: 91 })).toBe('character-91');
    expect(formatEntityInfo({ kind: 'skill', id: 3300 })).toBe('skill-3300');
    expect(formatEntityInfo({ kind: 'faction', id: 500001 })).toBe('faction-500001');
  });

  it('round-trips a faction and takes no item id on it', () => {
    const target = { kind: 'faction', id: 500001 } as const;
    expect(parseEntityInfo(`?info=${formatEntityInfo(target)}`)).toEqual(target);
    expect(parseEntityInfo('?info=faction-500001-2')).toBeNull();
    expect(parseEntityInfo('?info=faction-0')).toBeNull();
  });
});

describe('parseEntityInfo', () => {
  it('reads each kind from a search string', () => {
    expect(parseEntityInfo('?info=character-1')).toEqual({ kind: 'character', id: 1 });
    expect(parseEntityInfo('?info=corporation-98')).toEqual({ kind: 'corporation', id: 98 });
    expect(parseEntityInfo('?info=alliance-5')).toEqual({ kind: 'alliance', id: 5 });
    expect(parseEntityInfo('?info=faction-500001')).toEqual({ kind: 'faction', id: 500001 });
    expect(parseEntityInfo('?info=skill-3300')).toEqual({ kind: 'skill', id: 3300 });
    expect(parseEntityInfo('?info=type-34')).toEqual({ kind: 'type', id: 34 });
    expect(parseEntityInfo('?info=place-60003760')).toEqual({ kind: 'place', id: 60003760 });
    expect(parseEntityInfo('?info=place-1030000000000')).toEqual({
      kind: 'place',
      id: 1_030_000_000_000,
    });
  });

  it('takes no item id on a place', () => {
    expect(parseEntityInfo('?info=place-60003760-5')).toBeNull();
  });

  it('writes and rejects item types', () => {
    expect(formatEntityInfo({ kind: 'type', id: 34 })).toBe('type-34');
    expect(parseEntityInfo('?info=type-0')).toBeNull();
    expect(parseEntityInfo('?info=type-x')).toBeNull();
  });

  it('carries an owned item id on an item type only', () => {
    expect(formatEntityInfo({ kind: 'type', id: 47408, itemId: 1040000000001 })).toBe(
      'type-47408-1040000000001'
    );
    expect(parseEntityInfo('?info=type-47408-1040000000001')).toEqual({
      kind: 'type',
      id: 47408,
      itemId: 1040000000001,
    });
    expect(parseEntityInfo('?info=type-47408-0')).toBeNull();
    expect(parseEntityInfo('?info=character-1-2')).toBeNull();
    expect(parseEntityInfo('?info=type-47408-99999999999999999999')).toBeNull();
  });

  it('accepts a search without the leading ? and finds it among other params', () => {
    expect(parseEntityInfo('tab=a&info=skill-7&x=1')).toEqual({ kind: 'skill', id: 7 });
  });

  it('is null when absent or unreadable', () => {
    expect(parseEntityInfo('')).toBeNull();
    expect(parseEntityInfo('?tab=a')).toBeNull();
    expect(parseEntityInfo('?info=')).toBeNull();
    expect(parseEntityInfo('?info=character-')).toBeNull();
    expect(parseEntityInfo('?info=character-0')).toBeNull();
    expect(parseEntityInfo('?info=character-1.5')).toBeNull();
    expect(parseEntityInfo('?info=character-abc')).toBeNull();
    expect(parseEntityInfo('?info=station-1')).toBeNull();
    expect(parseEntityInfo('?info=character-99999999999999999999')).toBeNull();
  });
});

describe('entityInfoHref', () => {
  it('sets info on a location with no search', () => {
    expect(
      entityInfoHref({ pathname: '/contracts', search: '' }, { kind: 'character', id: 1 })
    ).toBe('/contracts?info=character-1');
  });

  it('keeps the other params', () => {
    expect(
      entityInfoHref(
        { pathname: '/market/browser', search: '?type=34&hub=jita' },
        { kind: 'skill', id: 3300 }
      )
    ).toBe('/market/browser?type=34&hub=jita&info=skill-3300');
  });

  it('replaces an info already there', () => {
    expect(
      entityInfoHref(
        { pathname: '/x', search: '?info=character-1&a=b' },
        { kind: 'corporation', id: 2 }
      )
    ).toBe('/x?info=corporation-2&a=b');
  });
});

describe('the infoTab param', () => {
  it('reads the tab a Show Info modal has open', () => {
    expect(parseInfoTab('?info=character-1&infoTab=interactions')).toBe('interactions');
    expect(parseInfoTab('?info=character-1')).toBeNull();
    expect(parseInfoTab('?infoTab=')).toBeNull();
    expect(parseInfoTab('?infoTab=a%20b')).toBeNull();
  });

  it('sets and clears it, keeping the other params', () => {
    const here = { pathname: '/contacts', search: '?info=character-1&a=b' };
    expect(infoTabHref(here, 'interactions')).toBe(
      '/contacts?info=character-1&a=b&infoTab=interactions'
    );
    expect(infoTabHref({ ...here, search: '?info=character-1&infoTab=x' }, null)).toBe(
      '/contacts?info=character-1'
    );
  });

  it('is dropped when another entity opens, and when info is removed', () => {
    expect(
      entityInfoHref(
        { pathname: '/x', search: '?info=character-1&infoTab=interactions' },
        { kind: 'corporation', id: 2 }
      )
    ).toBe('/x?info=corporation-2');
    expect(withoutEntityInfo('?info=character-1&infoTab=interactions&a=b')).toBe('?a=b');
  });
});

describe('entityInfoNavigation', () => {
  it('a first open is marked as opened in the app, at depth one', () => {
    expect(
      entityInfoNavigation(
        { pathname: '/a', search: '?x=1', state: null },
        { kind: 'skill', id: 3 }
      )
    ).toMatchObject({
      to: '/a?x=1&info=skill-3',
      state: { infoDepth: 1, infoInApp: true },
      replace: false,
    });
  });

  it('an open from open info counts one step deeper and keeps the rest of the state', () => {
    const here = { pathname: '/a', search: '?info=character-1', state: { keep: true } };
    const first = entityInfoNavigation(here, { kind: 'skill', id: 3 });
    expect(first.replace).toBe(false);
    expect(first.state).toMatchObject({ keep: true });
    expect(infoDepth(first.state)).toBe(2);
    const second = entityInfoNavigation(
      { ...here, search: '?info=skill-3', state: first.state },
      { kind: 'place', id: 4 }
    );
    expect(infoDepth(second.state)).toBe(3);
  });

  it('opening the info already open replaces it and keeps its state', () => {
    const here = { pathname: '/a', search: '?info=skill-3&infoTab=x', state: { infoDepth: 2 } };
    expect(entityInfoNavigation(here, { kind: 'skill', id: 3 })).toEqual({
      to: '/a?info=skill-3',
      state: here.state,
      replace: true,
    });
  });
});

describe('infoDepth', () => {
  it('is 1 for a cold state, or a depth written before this page load', () => {
    expect(infoDepth(undefined)).toBe(1);
    expect(infoDepth({ infoDepth: 3 })).toBe(1);
  });
});
