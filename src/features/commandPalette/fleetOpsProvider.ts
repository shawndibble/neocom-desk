import { opState } from '@/engine/fleets/ops';
import type { FleetOp, FleetOpState } from '@/engine/fleets/types';
import { rankedSearch } from '@/lib/rankedSearch';
import { GROUP_LIMIT, type PaletteProvider } from './types';

export interface FleetOpsProviderOptions {
  readonly ops: readonly FleetOp[];
  readonly navigate: (path: string) => void;
  readonly keywords: string;
  readonly describe: (op: FleetOp) => string;
  readonly stateHint: (state: FleetOpState) => string;
}

export function createFleetOpsProvider({
  ops,
  navigate,
  keywords,
  describe,
  stateHint,
}: FleetOpsProviderOptions): PaletteProvider {
  const open = ops
    .map((op) => ({ op, state: opState(op) }))
    .filter(({ state }) => state === 'live' || state === 'planned');
  return {
    id: 'fleet-ops',
    labelKey: 'fleets.integrations.opsGroup',
    order: 2.5,
    minQueryLength: 1,
    search: (query) =>
      rankedSearch(open, query, {
        primary: ({ op }) => op.name,
        secondary: [() => keywords],
        limit: open.length,
      })
        .sort(
          (a, b) =>
            Number(b.state === 'live') - Number(a.state === 'live') || a.op.startsAt - b.op.startsAt
        )
        .slice(0, GROUP_LIMIT)
        .map(({ op, state }) => ({
          id: op.id,
          label: op.name,
          sublabel: describe(op),
          hint: stateHint(state),
          run: () => navigate(`/fleets/${op.id}`),
        })),
  };
}
