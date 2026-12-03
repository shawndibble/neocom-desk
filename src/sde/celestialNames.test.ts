import { describe, expect, it } from 'vitest';
import { moonName, planetName, romanNumeral, stargateName } from './celestialNames';

describe('celestial names, in the format ESI served them', () => {
  it('writes the planet number as a Roman numeral', () => {
    expect([1, 4, 9, 14, 19, 40].map(romanNumeral)).toEqual(['I', 'IV', 'IX', 'XIV', 'XIX', 'XL']);
  });

  it('names a planet after its system and celestial index', () => {
    expect(planetName('Jita', 1)).toBe('Jita I');
    expect(planetName('Khabi', 14)).toBe('Khabi XIV');
    expect(planetName('Thera', 2)).toBe('Thera II');
  });

  it('names a moon after its planet and orbit index', () => {
    expect(moonName('Jita', 4, 4)).toBe('Jita IV - Moon 4');
  });

  it('names a stargate after its destination system', () => {
    expect(stargateName('Maurasi')).toBe('Stargate (Maurasi)');
  });
});
