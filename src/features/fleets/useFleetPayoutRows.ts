import { useCallback, useState } from 'react';
import { isSyncConfigured } from '@/app/syncStatus';
import type { FleetPayout } from '@/engine/communities/fleetPayouts';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import { loadMyCommunitiesCached } from '@/features/communities/communityStore';
import { loadFleetPayouts } from '@/features/communities/fleetPayoutStore';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { uidForCharacter } from '@/sync/uid';

export interface CommunityPayouts {
  id: string;
  name: string;
  payouts: FleetPayout[];
}

async function loadCommunityPayouts(characterId: number): Promise<CommunityPayouts[]> {
  if (!isSyncConfigured()) return [];
  const communities = await loadMyCommunitiesCached(characterId);
  return Promise.all(
    communities.map(async ({ id, name }) => ({
      id,
      name,
      payouts: await loadFleetPayouts(characterId, id),
    }))
  );
}

export type FleetPayoutRow = {
  key: string;
  name: string;
  op: FleetOp | null;
  createdAt: number;
} & (
  | { kind: 'local'; op: FleetOp; payout: FleetOpPayout }
  | {
      kind: 'community';
      communityId: string;
      payout: FleetPayout;
      mine: boolean;
      siblings: FleetPayout[];
    }
);

export function useFleetPayoutRows(characterId: number | null, ops: readonly FleetOp[]) {
  const [version, setVersion] = useState(0);
  const load = useCallback(() => loadCommunityPayouts(characterId!), [characterId]);
  const read = useKeptLoad(
    useKeyedLoad(characterId === null ? null : `${characterId}:${version}`, load),
    String(characterId)
  );
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  const myUid = characterId === null ? null : uidForCharacter(characterId);
  const communities = read.data ?? [];

  const local = ops.flatMap((op) =>
    (op.payouts ?? [])
      .filter((payout) => payout.communityId === null)
      .map((payout) => ({
        kind: 'local' as const,
        key: payout.id,
        name: payout.name,
        createdAt: payout.createdAt,
        op,
        payout,
      }))
  );
  const shared = communities.flatMap((community) =>
    community.payouts
      .filter((p) => p.ownerUid === myUid || (myUid !== null && p.memberUids.includes(myUid)))
      .map((payout) => ({
        kind: 'community' as const,
        key: `${community.id}:${payout.id}`,
        name: payout.name,
        createdAt: payout.createdAt,
        op: ops.find((op) => op.payouts?.some((ref) => ref.id === payout.id)) ?? null,
        communityId: community.id,
        payout,
        mine: payout.ownerUid === myUid,
        siblings: community.payouts,
      }))
  );
  const rows: FleetPayoutRow[] = [...local, ...shared].sort((a, b) => b.createdAt - a.createdAt);

  return {
    rows,
    communities,
    loading: read.status === 'loading',
    failed: read.status === 'failed',
    reload: read.status === 'failed' ? read.retry : reload,
  };
}
