import { describe, expect, it } from 'vitest';
import {
  BURST_BUFFS,
  burstBuff,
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
