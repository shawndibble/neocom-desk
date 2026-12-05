import { useEffect, useRef } from 'react';
import {
  closedDayRecordChangeId,
  planClosedDayFix,
  type ClosedDay,
  type ClosedDayPlan,
} from '@/engine/corpTaxBook/closedDayFix';
import {
  MINING_TAX_ASSIGNMENTS,
  MINING_TAX_PAYMENT_LINKS,
  MINING_TAX_RECORD_CHANGES,
} from '@/sync/syncedCollections';
import { fixClosedDay } from '../ledgerActions';
import type { PayeeRunningAccounts } from '../payeeRunningAccounts';
import { collectionsPulled } from '../syncReadiness';
import type { CorpBookView } from './corpBookView';

type Accounts = Pick<PayeeRunningAccounts, 'of' | 'historyOf'>;

export function paidIntoOf(day: ClosedDay, accounts: Accounts): Set<string> {
  return new Set(
    day.allocations.flatMap((a) => {
      if (a.id === undefined) return [];
      const account = (accounts.of(a.payeeId) ?? accounts.historyOf(a.payeeId))?.account;
      return account?.moneyAppliedOn(day.date) ? [a.id] : [];
    })
  );
}

export function closedDayPlans(view: CorpBookView, accounts: Accounts): ClosedDayPlan[] {
  return view.overlay.closedDays
    .map((day) => planClosedDayFix(day, paidIntoOf(day, accounts)))
    .filter((plan) => plan.state !== 'aligned');
}

function closedDayFixReady(characterIds: readonly number[]): Promise<boolean> {
  return collectionsPulled(characterIds, [
    MINING_TAX_RECORD_CHANGES.remoteName,
    MINING_TAX_PAYMENT_LINKS.remoteName,
    MINING_TAX_ASSIGNMENTS.remoteName,
  ]);
}

export function useClosedDayFixes(
  view: CorpBookView | null,
  accounts: Accounts | null,
  onFixed?: () => void
): void {
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!view || !accounts) return;
    const due = closedDayPlans(view, accounts)
      .filter((plan) => plan.state === 'fix')
      .map((plan) => ({ plan, id: closedDayRecordChangeId(plan, 'autoFix') }))
      .filter(({ id }) => !tried.current.has(id));
    if (due.length === 0) return;
    for (const { id } of due) tried.current.add(id);
    const forget = (ids: readonly string[]) => {
      for (const id of ids) tried.current.delete(id);
    };
    void (async () => {
      const characterIds = [...new Set(due.map(({ plan }) => plan.characterId))];
      if (!(await closedDayFixReady(characterIds))) return forget(due.map((d) => d.id));
      let fixed = false;
      for (const { plan, id } of due) {
        const result = await fixClosedDay(plan, 'autoFix');
        if (!result.ok || result.value.stale) forget([id]);
        else if (result.value.change) fixed = true;
      }
      if (fixed) onFixed?.();
    })().catch(() => forget(due.map((d) => d.id)));
  }, [view, accounts, onFixed]);
}
