import { describe, expect, it } from 'vitest';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import { corpFleetOps, fleetOps, isCorpOp } from './fleetModels';
import type { BuildContext, Feeds } from './types';

const ctx = { t: (key: string) => key, now: 0 } as unknown as BuildContext;

const corpOp = opFixture({
  id: 'corp',
  audience: { kind: 'corp', id: '10', name: 'Corp' },
  startsAt: 5,
  signUps: [signUpFixture(1)],
});

const feeds = (ops = [opFixture({ id: 'live', startedAt: Date.now() }), corpOp]) =>
  ({
    fleetOps: {
      data: { ops, corporationId: 10, hullNames: new Map() },
      loading: false,
      error: false,
    },
  }) as Feeds;

describe('fleet op widgets', () => {
  it('lists live ops before planned ones, each opening its op', () => {
    const view = fleetOps(feeds(), ctx);
    expect(view.table!.rows.map((row) => row.to)).toEqual(['/fleets/live', '/fleets/corp']);
  });

  it('keeps only the corp and alliance ops on the corp board', () => {
    const view = corpFleetOps(feeds(), ctx);
    expect(view.table!.rows.map((row) => row.key)).toEqual(['corp']);
    expect(isCorpOp(corpOp, 11)).toBe(false);
  });

  it('says so when nothing is planned', () => {
    const view = fleetOps(feeds([]), ctx);
    expect(view.status.isEmpty).toBe(true);
    expect(view.emptyMessage).toBe('overview.widgets.fleetOps.empty');
  });
});
