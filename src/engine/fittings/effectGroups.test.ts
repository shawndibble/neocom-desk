import { describe, expect, it } from 'vitest';
import { matchesEffectGroup, parseEffectGroups, type EffectGroup } from './effectGroups';

const group: EffectGroup = {
  id: 'g1',
  name: 'Shield doctrine',
  fittings: [
    { id: 'saved:1', name: 'Claymore', count: 1 },
    { id: 'saved:2', name: 'Scimitar', count: 2 },
  ],
  seen: [{ buffId: 22, percent: 22.4 }],
};

describe('parseEffectGroups', () => {
  it('keeps well-formed groups', () => {
    expect(parseEffectGroups([group])).toEqual([group]);
  });

  it('drops what is not a group, and bad parts of one', () => {
    expect(parseEffectGroups('nope')).toBeNull();
    expect(
      parseEffectGroups([
        { id: 'x' },
        {
          ...group,
          fittings: [...group.fittings, { id: 'saved:3', name: 'Bad', count: 0 }],
          seen: [...group.seen, { buffId: 10, percent: 'a' }],
        },
      ])
    ).toEqual([group]);
  });
  it('drops a burst stronger than the game can show, a repeat, and an over-long name', () => {
    expect(
      parseEffectGroups([
        {
          ...group,
          fittings: [...group.fittings, { id: 'saved:1', name: 'Claymore again', count: 1 }],
          seen: [...group.seen, { buffId: 22, percent: 30 }, { buffId: 10, percent: 1e6 }],
        },
        { ...group, id: 'g2', name: 'x'.repeat(81) },
      ])
    ).toEqual([group]);
  });
});

describe('matchesEffectGroup', () => {
  it('matches the same fittings, counts and bursts in any order', () => {
    expect(
      matchesEffectGroup(
        group,
        [
          { id: 'saved:2', count: 2 },
          { id: 'saved:1', count: 1 },
        ],
        [{ buffId: 22, percent: 22.4 }]
      )
    ).toBe(true);
  });

  it('notices a changed count, a missing fitting or a changed burst', () => {
    const fits = [
      { id: 'saved:1', count: 1 },
      { id: 'saved:2', count: 2 },
    ];
    expect(matchesEffectGroup(group, [fits[0]!, { id: 'saved:2', count: 3 }], group.seen)).toBe(
      false
    );
    expect(matchesEffectGroup(group, [fits[0]!], group.seen)).toBe(false);
    expect(matchesEffectGroup(group, fits, [{ buffId: 22, percent: 20 }])).toBe(false);
  });
});
