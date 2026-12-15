import { useMemo } from 'react';
import { sentShareLinks } from '@/engine/communities/fleetShareWallet';
import { localLinkWindow, markPaid, walletShares } from '@/engine/fleets/payout';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import {
  useAutoTickShares,
  useOwnWalletJournal,
} from '@/features/communities/fleetShareWalletLinks';
import { changeOp } from './fleetStore';

export function useLocalPayoutWallet(
  op: FleetOp,
  ops: readonly FleetOp[],
  payout: FleetOpPayout,
  onFailed: () => void
) {
  const setPaid = (characterIds: number[] | null, paid: boolean) =>
    changeOp(op.id, (current) => ({
      payouts: markPaid(current.payouts ?? [], payout.id, characterIds, paid),
    }));
  const journal = useOwnWalletJournal(op.characterId, true);
  const shares = useMemo(() => walletShares(payout), [payout]);
  const { from, until } = localLinkWindow(ops, op, payout);
  const links = useMemo(
    () => sentShareLinks({ from, until }, op.characterId, shares, journal ?? []),
    [from, until, op.characterId, shares, journal]
  );
  useAutoTickShares({
    owner: `${op.id}:${payout.id}`,
    payoutId: payout.id,
    shares,
    links,
    setPaid: (shareId) => setPaid([Number(shareId)], true),
    onTicked: () => undefined,
    onFailed,
  });
  return { links, setPaid };
}
