// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { factionBackground, readBackground, saveBackground } from './shipBackground';

afterEach(() => localStorage.clear());

describe('factionBackground', () => {
  it.each([
    [500001, 'caldari'],
    [500002, 'minmatar'],
    [500003, 'amarr'],
    [500004, 'gallente'],
    [500010, 'caldari'],
    [500011, 'minmatar'],
    [500012, 'amarr'],
    [500019, 'amarr'],
    [500020, 'gallente'],
  ])('gives faction %i the %s sky', (faction, sky) => {
    expect(factionBackground(faction)).toBe(sky);
  });

  it('leaves a ship with no race sky on the nebula', () => {
    expect(factionBackground(500014)).toBe('default');
    expect(factionBackground(500026)).toBe('default');
    expect(factionBackground(undefined)).toBe('default');
  });
});

describe('saved background', () => {
  it('remembers a pick per ship', () => {
    saveBackground(587, 'transparent', 'minmatar');
    expect(readBackground(587)).toBe('transparent');
    expect(readBackground(588)).toBeNull();
  });

  it('forgets a pick that is the ship’s own default, so the default can change later', () => {
    saveBackground(587, 'transparent', 'minmatar');
    saveBackground(587, 'minmatar', 'minmatar');
    expect(readBackground(587)).toBeNull();
  });

  it('keeps the nebula as a pick for a ship whose default is a sky', () => {
    saveBackground(587, 'default', 'minmatar');
    expect(readBackground(587)).toBe('default');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('shipBackground.587', 'mars');
    expect(readBackground(587)).toBeNull();
  });
});
