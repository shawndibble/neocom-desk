import { describe, expect, it, vi } from 'vitest';
import { opFixture } from '@/engine/fleets/testOps';
import { createFleetOpsProvider } from './fleetOpsProvider';

const OPS = [
  opFixture({ id: 'later', name: 'Moon mining', startsAt: 200 }),
  opFixture({ id: 'sooner', name: 'Moon roam', startsAt: 100 }),
  opFixture({ id: 'live', name: 'Moon defence', startsAt: 300, startedAt: 300 }),
  opFixture({ id: 'done', name: 'Moon past', startedAt: 1, endedAt: 2 }),
  opFixture({ id: 'off', name: 'Moon off', cancelledAt: 1 }),
];

const provider = (navigate: (path: string) => void = vi.fn()) =>
  createFleetOpsProvider({
    ops: OPS,
    navigate,
    keywords: 'fleet op',
    describe: (op) => op.name,
    stateHint: (state) => state,
  });

const search = (query: string, navigate?: (path: string) => void) =>
  provider(navigate).search(query, new AbortController().signal) as unknown as {
    id: string;
    run: () => void;
  }[];

describe('createFleetOpsProvider', () => {
  it('finds live ops first, then upcoming ones by start, and leaves out finished ones', () => {
    expect(search('moon').map((r) => r.id)).toEqual(['live', 'sooner', 'later']);
  });

  it('finds every open op by the fleet keyword', () => {
    expect(search('fleet')).toHaveLength(3);
  });

  it('opens the op', () => {
    const navigate = vi.fn();
    const [first] = search('roam', navigate);
    first!.run();
    expect(navigate).toHaveBeenCalledWith('/fleets/sooner');
  });
});
