import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import {
  changePayee,
  undoPayeeChange,
  type PayeeChangeInput,
  type PayeeChangeReceipt,
} from './ledgerActions';
import { autoReconnects, type OrphanGroup } from './orphanedPayees';
import { declineReconnects, loadDeclinedReconnects } from './orphanRecoveryStore';
import type { TaxToast } from './useContinuations';

interface Args {
  groups: readonly OrphanGroup[];
  isBookOwned: (payeeId: string) => boolean;
  payments: PayeeChangeInput['payments'];
  refresh: () => void;
  setToast: (toast: TaxToast) => void;
}

export function useAutoReconnect({ groups, isBookOwned, payments, refresh, setToast }: Args) {
  const { t } = useTranslation();
  const attempted = useRef(new Set<string>());
  const [declinedVersion, setDeclinedVersion] = useState(0);
  const declined = useKeyedLoad(
    groups.length > 0 ? String(declinedVersion) : null,
    loadDeclinedReconnects
  );
  const auto = useMemo(
    () =>
      declined.status === 'ready'
        ? autoReconnects(groups, { declined: declined.data, isBookOwned })
        : [],
    [declined, groups, isBookOwned]
  );

  const undo = useCallback(
    async (receipts: readonly PayeeChangeReceipt[]) => {
      for (const receipt of [...receipts].reverse()) {
        if (!(await undoPayeeChange(receipt)).ok) {
          refresh();
          return setToast({ message: t('miningTax.saveFailed') });
        }
      }
      const deleted = receipts.flatMap((r) => r.deletedPayeeIds);
      if (deleted.length > 0) {
        await declineReconnects(deleted);
        setDeclinedVersion((v) => v + 1);
      }
      refresh();
      setToast({ message: t('miningTax.changePayee.undone') });
    },
    [refresh, setToast, t]
  );

  useEffect(() => {
    const todo = auto.filter((g) => !attempted.current.has(g.payeeId));
    if (todo.length === 0) return;
    for (const g of todo) attempted.current.add(g.payeeId);
    void (async () => {
      const done: { count: number; name: string; receipt: PayeeChangeReceipt }[] = [];
      let failed = false;
      for (const group of todo) {
        if (group.target.kind !== 'payee') continue;
        const payee = group.target.payees[0]!;
        const result = await changePayee(payee, {
          assignments: group.assignments,
          onlyDeletedPayees: true,
          payments,
        });
        if (!result.ok) {
          attempted.current.delete(group.payeeId);
          failed = true;
        } else if (result.value.originals.length > 0) {
          done.push({
            count: result.value.originals.length,
            name: payee.name,
            receipt: result.value,
          });
        }
      }
      if (done.length === 0) {
        if (failed) setToast({ message: t('miningTax.saveFailed') });
        return;
      }
      refresh();
      setToast({
        message: t('miningTax.orphaned.reconnected', {
          count: done.reduce((n, d) => n + d.count, 0),
          names: [...new Set(done.map((d) => d.name))].join(', '),
        }),
        onUndo: () => void undo(done.map((d) => d.receipt)),
      });
    })();
  }, [auto, payments, refresh, setToast, t, undo]);

  return { settled: groups.length === 0 || declined.status === 'ready', reconnecting: auto, undo };
}
