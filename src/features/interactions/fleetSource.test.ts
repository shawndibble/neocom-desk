import { describe, expect, it } from 'vitest';
import { opFixture } from '@/engine/fleets/testOps';
import { MINUTE_MS } from '@/lib/age';
import { fleetInteractions } from './fleetSource';

const t = (key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${Object.values(values).join(' ')}` : key;

const flew = (characterId: number, minutes: number) => ({
  characterId,
  spans: [{ from: 0, to: minutes * MINUTE_MS, shipTypeId: 587, systemId: 1 }],
});

const shared = opFixture({
  id: 'shared',
  name: 'Home defence',
  startedAt: 1,
  attendance: { pilots: [flew(1, 74), flew(2, 66)], lastReadAt: null, gaps: [] },
});

describe('fleet interactions', () => {
  it('lists the ops both pilots were in, with how long each stayed', () => {
    const rows = fleetInteractions(
      [shared, opFixture({ id: 'alone' })],
      2,
      'Mira',
      [1],
      new Map([[587, 'Rifter']]),
      t
    );
    expect(rows).toEqual([
      expect.objectContaining({
        kind: 'fleet',
        at: 1,
        title: 'Home defence',
        to: '/fleets/shared',
        characterId: 1,
        detail: 'interactions.fleet.detail Mira 66 Rifter 74',
      }),
    ]);
  });

  it('lists nothing for a pilot never flown with', () => {
    expect(fleetInteractions([shared], 3, 'Kade', [1], new Map(), t)).toEqual([]);
  });
});

describe('corp fleet interactions', () => {
  it('lists a corp op the pilot flew even when none of my characters did', () => {
    const rows = fleetInteractions([shared], 2, 'Mira', [9], new Map([[587, 'Rifter']]), t, true);
    expect(rows).toEqual([
      expect.objectContaining({
        characterId: undefined,
        detail: 'interactions.fleet.theirs Mira 66 Rifter',
      }),
    ]);
  });
});
