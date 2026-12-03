import { describe, expect, it } from 'vitest';
import { nearestPilot, pilotOrigins, type PilotOrigin } from './nearestPilot';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const HOUR = 3_600_000;

describe('pilotOrigins', () => {
  it('lists each Character where they are and at every jump clone whose system is known', () => {
    const origins = pilotOrigins(
      [
        {
          characterId: 1,
          systemId: 30000142,
          clones: {
            jump_clones: [{ location_id: 60011866 }, { location_id: 1_000_000_000_001 }],
            last_clone_jump_date: new Date(NOW - 18 * HOUR).toISOString(),
          },
          synchronizingLevel: 0,
        },
        { characterId: 2, systemId: null, clones: null, synchronizingLevel: 5 },
      ],
      new Map([[60011866, 30002659]]),
      NOW
    );
    expect(origins).toEqual([
      { kind: 'pilot', characterId: 1, systemId: 30000142 },
      { kind: 'clone', characterId: 1, systemId: 30002659, readyAt: NOW + 6 * HOUR },
    ]);
  });

  it('marks a clone ready when its owner can clone jump now', () => {
    const [clone] = pilotOrigins(
      [
        {
          characterId: 1,
          systemId: null,
          clones: {
            jump_clones: [{ location_id: 60011866 }],
            last_clone_jump_date: new Date(NOW - 20 * HOUR).toISOString(),
          },
          synchronizingLevel: 5,
        },
      ],
      new Map([[60011866, 30002659]]),
      NOW
    );
    expect(clone).toEqual({ kind: 'clone', characterId: 1, systemId: 30002659, readyAt: null });
  });
});

describe('nearestPilot', () => {
  const pilot = (characterId: number, systemId: number): PilotOrigin => ({
    kind: 'pilot',
    characterId,
    systemId,
  });
  const clone = (
    characterId: number,
    systemId: number,
    readyAt: number | null = null
  ): PilotOrigin => ({
    kind: 'clone',
    characterId,
    systemId,
    readyAt,
  });

  it('picks the origin with the fewest jumps', () => {
    const jumps = new Map([
      [1, 9],
      [2, 4],
      [3, 2],
    ]);
    expect(nearestPilot([pilot(1, 1), pilot(2, 2), clone(1, 3)], jumps)).toEqual({
      ...clone(1, 3),
      jumps: 2,
    });
  });

  it('prefers a flying pilot over a clone at the same distance, then the clone ready first', () => {
    const jumps = new Map([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(nearestPilot([clone(1, 1), pilot(2, 2)], jumps)).toEqual({ ...pilot(2, 2), jumps: 3 });
    expect(nearestPilot([clone(1, 1, NOW + HOUR), clone(2, 3)], jumps)).toEqual({
      ...clone(2, 3),
      jumps: 3,
    });
  });

  it('skips origins with no route and returns nothing when none is reachable', () => {
    const jumps = new Map<number, number | null>([[1, null]]);
    expect(nearestPilot([pilot(1, 1), pilot(2, 2)], jumps)).toBeNull();
    expect(nearestPilot([], jumps)).toBeNull();
  });
});
