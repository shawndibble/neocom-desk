import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import { useLocalPayoutWallet } from './useLocalPayoutWallet';

export function LocalPayoutWalletSync({
  op,
  ops,
  payout,
}: {
  op: FleetOp;
  ops: readonly FleetOp[];
  payout: FleetOpPayout;
}) {
  useLocalPayoutWallet(op, ops, payout, () => undefined);
  return null;
}
