import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLandingSource, landingSourceFrom, takeLandingSource } from './landingSource';

function fakeWindow(href: string) {
  const url = new URL(href);
  const replaceState = vi.fn();
  return {
    location: { pathname: url.pathname, search: url.search, hash: url.hash },
    history: { state: { idx: 3 }, replaceState },
    replaceState,
  };
}

afterEach(() => {
  takeLandingSource();
});

describe('landingSourceFrom', () => {
  it('reads an allowlisted src value, case-insensitively', () => {
    expect(landingSourceFrom('?src=youtube')).toBe('youtube');
    expect(landingSourceFrom('?a=1&src=Reddit')).toBe('reddit');
  });

  it('drops a value outside the allowlist', () => {
    expect(landingSourceFrom('?src=someone@example.com')).toBeUndefined();
    expect(landingSourceFrom('?src=')).toBeUndefined();
    expect(landingSourceFrom('')).toBeUndefined();
  });
});

describe('captureLandingSource', () => {
  it('keeps the source for one take and strips src from the address', () => {
    const win = fakeWindow('https://neocomdesk.com/market/browser?src=youtube&type=34#top');
    captureLandingSource(win.location, win.history);

    expect(win.replaceState).toHaveBeenCalledWith({ idx: 3 }, '', '/market/browser?type=34#top');
    expect(takeLandingSource()).toBe('youtube');
    expect(takeLandingSource()).toBeUndefined();
  });

  it('strips an unknown src without keeping it', () => {
    const win = fakeWindow('https://neocomdesk.com/?src=spam');
    captureLandingSource(win.location, win.history);

    expect(win.replaceState).toHaveBeenCalledWith({ idx: 3 }, '', '/');
    expect(takeLandingSource()).toBeUndefined();
  });

  it('leaves an address without src alone', () => {
    const win = fakeWindow('https://neocomdesk.com/ships?tab=tree');
    captureLandingSource(win.location, win.history);

    expect(win.replaceState).not.toHaveBeenCalled();
    expect(takeLandingSource()).toBeUndefined();
  });
});
