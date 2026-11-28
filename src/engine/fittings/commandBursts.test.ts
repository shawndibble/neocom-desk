import { describe, expect, it } from 'vitest';
import {
  BURST_BUFFS,
  burstBuff,
  buffWinner,
  isSeenPercent,
  parseSeenPercent,
  seenBuffs,
  strongestPerBuff,
} from './commandBursts';

describe('burst buffs', () => {
  it('lists each buff once, the hidden Enhanced Mining Surveyor left out', () => {
    const ids = BURST_BUFFS.map((buff) => buff.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(2474);
    expect(burstBuff(10)?.name).toBe('Shield Resistance Bonus');
    expect(burstBuff(999)).toBeUndefined();
  });
});

describe('seenBuffs', () => {
  it('turns the % from the game into the engine value, signed as the charge signs it', () => {
    expect(
      seenBuffs([
        { buffId: 10, percent: 25.9 },
        { buffId: 22, percent: 22.4 },
      ])
    ).toEqual([
      { id: 10, value: -25.9 },
      { id: 22, value: 22.4 },
    ]);
  });

  it('drops a buff the table does not know', () => {
    expect(seenBuffs([{ buffId: 999, percent: 10 }])).toEqual([]);
  });
});

describe('parseSeenPercent', () => {
  it('reads the number with or without its sign or %', () => {
    expect(parseSeenPercent('25.9')).toBe(25.9);
    expect(parseSeenPercent('-15.3%')).toBe(15.3);
    expect(parseSeenPercent(' +8 ')).toBe(8);
    expect(parseSeenPercent('12,5')).toBe(12.5);
  });

  it('rejects zero, blanks and words', () => {
    expect(parseSeenPercent('0')).toBeNull();
    expect(parseSeenPercent('')).toBeNull();
    expect(parseSeenPercent('abc')).toBeNull();
    expect(parseSeenPercent('1000')).toBeNull();
  });
});

describe('strongestPerBuff', () => {
  it('keeps the strongest of each buff, whichever way its sign runs', () => {
    expect(
      strongestPerBuff([
        { id: 10, value: -20 },
        { id: 10, value: -25.9 },
        { id: 22, value: 30 },
        { id: 22, value: 12 },
      ])
    ).toEqual([
      { id: 10, value: -25.9 },
      { id: 22, value: 30 },
    ]);
  });
});

describe('buffWinner', () => {
  const landed = [{ id: 10, value: -25.9 }];
  const sources = [
    { name: 'Claymore', buffs: [{ id: 10, value: -25.9 }] },
    { name: 'Vulture', buffs: [{ id: 10, value: -20 }] },
  ];

  it('is nothing when this buff is what landed, or nothing landed for it', () => {
    expect(buffWinner(landed, sources, [], 10, 25.9)).toBeNull();
    expect(buffWinner(landed, sources, [], 22, 10)).toBeNull();
  });

  it('names the source whose buff landed over a weaker one', () => {
    expect(buffWinner(landed, sources, [], 10, 20)).toEqual({
      strength: 25.9,
      source: 'Claymore',
      typed: false,
    });
  });

  it('says a typed burst won, or that no listed source did', () => {
    expect(buffWinner(landed, [], [{ id: 10, value: -25.9 }], 10, 20)).toEqual({
      strength: 25.9,
      source: null,
      typed: true,
    });
    expect(buffWinner(landed, [], [], 10, 20)).toEqual({
      strength: 25.9,
      source: null,
      typed: false,
    });
  });
});

describe('isSeenPercent', () => {
  it('takes what the game can show, above 0 and under 1000', () => {
    expect([0.01, 999.9].every(isSeenPercent)).toBe(true);
    expect([0, -1, 1000, Number.NaN].some(isSeenPercent)).toBe(false);
  });
});
