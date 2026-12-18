import { describe, expect, it } from 'vitest';
import { lossChoices } from './lossChoices';

const HOUR = 3_600_000;
const loss = (killmailId: number, killedAt: number) => ({
  killmailId,
  killmailHash: 'a'.repeat(40),
  hullTypeId: 621,
  classId: 26,
  solarSystemId: 30000142,
  killedAt,
});

describe('lossChoices', () => {
  const op = { startedAt: 10 * HOUR, endedAt: null, now: 20 * HOUR };

  it('lists losses from the op start to now, newest first, as ESI links the server accepts', () => {
    const out = lossChoices([loss(1, 9 * HOUR), loss(2, 11 * HOUR), loss(3, 15 * HOUR)], op, []);
    expect(out.map((c) => c.killmailId)).toEqual([3, 2]);
    expect(out[0]!.link).toBe(`https://esi.evetech.net/latest/killmails/3/${'a'.repeat(40)}/`);
  });

  it('stops at the end of an ended op', () => {
    const out = lossChoices(
      [loss(1, 11 * HOUR), loss(2, 18 * HOUR)],
      { ...op, endedAt: 12 * HOUR },
      []
    );
    expect(out.map((c) => c.killmailId)).toEqual([1]);
  });

  it('leaves out losses already claimed, and offers nothing before the op has started', () => {
    expect(
      lossChoices([loss(1, 11 * HOUR), loss(2, 12 * HOUR)], op, [1]).map((c) => c.killmailId)
    ).toEqual([2]);
    expect(lossChoices([loss(1, 11 * HOUR)], { ...op, startedAt: null }, [])).toEqual([]);
  });
});
