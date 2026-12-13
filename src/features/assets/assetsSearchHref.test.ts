import { describe, expect, it } from 'vitest';
import { assetsSearchHref } from './assetsSearchHref';

describe('assetsSearchHref', () => {
  it('searches by name with the category and blueprint filters cleared', () => {
    expect(assetsSearchHref("Pilot's Rifter", false)).toBe(
      '/assets/items?q=Pilot%27s+Rifter&cat=all&bp=any'
    );
  });

  it('widens to every character on request', () => {
    expect(assetsSearchHref('Rifter', true)).toBe(
      '/assets/items?q=Rifter&cat=all&bp=any&chars=all'
    );
  });
});
