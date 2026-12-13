import { describe, expect, it } from 'vitest';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import { toFleetOpSources } from './fleetBoardSources';

const t = (key: string) => key;

describe('toFleetOpSources', () => {
  it('leaves out cancelled ops and mutes finished ones', () => {
    const sources = toFleetOpSources(
      [
        opFixture({ id: 'done', startedAt: 1, endedAt: 2 }),
        opFixture({ id: 'off', cancelledAt: 1 }),
      ],
      new Set(),
      t
    );
    expect(sources.map((s) => [s.id, s.muted])).toEqual([['done', true]]);
  });

  it('carries my own sign-up as the response and marks a live op', () => {
    const [source] = toFleetOpSources(
      [
        opFixture({
          startedAt: 1,
          signUps: [signUpFixture(1, { answer: 'maybe' }), signUpFixture(2)],
        }),
      ],
      new Set([1]),
      t
    );
    expect(source).toMatchObject({
      response: 'tentative',
      pastLabelKey: 'fleets.integrations.liveNow',
    });
  });
});
