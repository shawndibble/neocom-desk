import { useMemo } from 'react';
import type { PayeeRecord } from '@/db';
import {
  canonicalizePayeeFilter,
  canonicalPayeeId,
  resolvePayeeFilter,
  togglePayeeFilter,
  type PayeeFilter,
  UNKNOWN_PAYEE_FILTER,
} from './payeeFilter';

export function usePayeeFilter(
  payeeFilter: PayeeFilter,
  setPayeeFilter: (next: PayeeFilter) => void,
  filterPayees: readonly PayeeRecord[],
  aliases: ReadonlyMap<string, string>,
  hasUnknownPayee = false
) {
  const canon = (payeeId: string) => canonicalPayeeId(aliases, payeeId);
  const universe = useMemo(
    () => [...filterPayees.map((p) => p.id), ...(hasUnknownPayee ? [UNKNOWN_PAYEE_FILTER] : [])],
    [filterPayees, hasUnknownPayee]
  );
  const resolvedPayeeFilter = useMemo(
    () => resolvePayeeFilter(canonicalizePayeeFilter(payeeFilter, aliases), universe),
    [payeeFilter, universe, aliases]
  );

  function togglePayee(payeeId: string) {
    setPayeeFilter(togglePayeeFilter(resolvedPayeeFilter, universe, canon(payeeId)));
  }

  return { resolvedPayeeFilter, togglePayee };
}
