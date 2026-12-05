import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { PayeeRecord } from '@/db';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { resolveCategories, resolveNames } from '@/features/character/names';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { AttentionItem } from './AttentionStrip';
import { ChangePayeeDialog } from './ChangePayeeDialog';
import { allMembers, type DisplayRow } from './groupRows';
import { changePayee, undoPayeeChange, type PayeeChangeReceipt } from './ledgerActions';
import {
  autoReconnects,
  findOrphanGroups,
  isOrphanedRow,
  type OrphanGroup,
} from './orphanedPayees';
import { declineReconnects, loadDeclinedReconnects, payeesPulled } from './orphanRecoveryStore';
import type { MadePayment } from './paymentLinks';
import { linksReady } from './paymentLinkStore';
import { RecreatePayeeDialog, type RecreateTarget } from './RecreatePayeeDialog';

export interface TaxToast {
  message: string;
  onUndo?: () => void;
}

interface Args {
  personalRows: readonly DisplayRow[];
  allPayees: readonly PayeeRecord[];
  pickablePayees: readonly PayeeRecord[];
  links: readonly PayeePaymentLink[];
  madePayments: readonly MadePayment[];
  madePaymentsFresh: boolean;
  characterIds: readonly number[];
  isBookOwned: (payeeId: string) => boolean;
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  refresh: () => void;
  setToast: (toast: TaxToast | null) => void;
}

const ENTITY_KINDS = new Set(['character', 'corporation', 'alliance']);

export function useOrphanedPayees({
  personalRows,
  allPayees,
  pickablePayees,
  links,
  madePayments,
  madePaymentsFresh,
  characterIds,
  isBookOwned,
  pricesFor,
  refresh,
  setToast,
}: Args) {
  const { t } = useTranslation();
  const [changeRows, setChangeRows] = useState<readonly DisplayRow[] | null>(null);
  const [recreate, setRecreate] = useState<RecreateTarget | null>(null);
  const attempted = useRef(new Set<string>());
  const [declinedVersion, setDeclinedVersion] = useState(0);

  const known = useMemo(() => new Set(allPayees.map((p) => p.id)), [allPayees]);
  const isOrphaned = useCallback((dr: DisplayRow) => isOrphanedRow(dr, known), [known]);
  const groups = useMemo(
    () =>
      findOrphanGroups({
        assignments: personalRows.flatMap((dr) => allMembers(dr).map((m) => m.assignment)),
        payees: allPayees,
        links,
        payments: madePayments,
      }),
    [personalRows, allPayees, links, madePayments]
  );

  const characterKey = characterIds.join(',');
  const gate = useKeyedLoad(
    groups.length > 0 && madePaymentsFresh
      ? `${characterKey}|${groups.length}|${declinedVersion}`
      : null,
    useCallback(async () => {
      const ids = characterKey.split(',').map(Number);
      const ready = (await payeesPulled(ids)) && (await linksReady(ids));
      return { ready, declined: await loadDeclinedReconnects() };
    }, [characterKey])
  );
  const declined = gate.data?.declined;
  const auto = useMemo(
    () => (gate.data?.ready && declined ? autoReconnects(groups, { declined, isBookOwned }) : []),
    [gate.data, declined, groups, isBookOwned]
  );

  const undoAll = useCallback(
    async (receipts: readonly PayeeChangeReceipt[]) => {
      for (const receipt of [...receipts].reverse()) await undoPayeeChange(receipt);
      const dead = receipts.flatMap((r) =>
        r.originals.flatMap((a) =>
          a.payeeId === undefined || known.has(a.payeeId) ? [] : [a.payeeId]
        )
      );
      if (dead.length > 0) {
        await declineReconnects(dead);
        setDeclinedVersion((v) => v + 1);
      }
      refresh();
      setToast({ message: t('miningTax.changePayee.undone') });
    },
    [known, refresh, setToast, t]
  );

  useEffect(() => {
    const todo = auto.filter((g) => !attempted.current.has(g.payeeId));
    if (todo.length === 0) return;
    for (const g of todo) attempted.current.add(g.payeeId);
    void (async () => {
      const done: { group: OrphanGroup; receipt: PayeeChangeReceipt; name: string }[] = [];
      for (const group of todo) {
        if (group.target.kind !== 'payee') continue;
        const payee = group.target.payees[0]!;
        const result = await changePayee(payee, { assignments: group.assignments });
        if (result.ok) done.push({ group, receipt: result.value, name: payee.name });
      }
      if (done.length === 0) return;
      refresh();
      setToast({
        message: t('miningTax.orphaned.reconnected', {
          count: done.reduce((n, d) => n + d.group.assignments.length, 0),
          names: [...new Set(done.map((d) => d.name))].join(', '),
        }),
        onUndo: () => void undoAll(done.map((d) => d.receipt)),
      });
    })();
  }, [auto, refresh, setToast, t, undoAll]);

  const pending = useMemo(() => {
    const autoIds = new Set(auto.map((g) => g.payeeId));
    return groups.filter((g) => !autoIds.has(g.payeeId));
  }, [groups, auto]);
  const newEntityIds = pending.flatMap((g) =>
    g.target.kind === 'needs-payee' ? [g.target.entityId] : []
  );
  const entityKey = [...new Set(newEntityIds)].sort().join(',');
  const entities = useKeyedLoad(
    entityKey === '' ? null : entityKey,
    useCallback(async () => {
      const ids = entityKey.split(',').map(Number);
      const [names, categories] = await Promise.all([resolveNames(ids), resolveCategories(ids)]);
      return { names, categories };
    }, [entityKey])
  );

  const rowsOf = useCallback(
    (assignmentIds: ReadonlySet<string>) =>
      personalRows.filter((dr) => allMembers(dr).some((m) => assignmentIds.has(m.assignment.id))),
    [personalRows]
  );

  const changed = useCallback(
    (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => {
      refresh();
      setToast({
        message: t('miningTax.changePayee.done', { count, name: payee.name }),
        onUndo: () => void undoAll([receipt]),
      });
    },
    [refresh, setToast, t, undoAll]
  );

  async function reassign(group: OrphanGroup, payee: PayeeRecord) {
    const result = await changePayee(payee, { assignments: group.assignments });
    if (!result.ok) return setToast({ message: t('miningTax.saveFailed') });
    changed(result.value, payee, group.assignments.length);
  }

  const attentionItems: AttentionItem[] = [];
  const detail = <p>{t('miningTax.attention.orphanedDetail')}</p>;
  const unmatched = pending.filter((g) => g.target.kind === 'unmatched');
  for (const group of pending) {
    const { target } = group;
    if (target.kind === 'unmatched') continue;
    const count = group.assignments.length;
    const name =
      target.kind === 'payee'
        ? target.payees[0]!.name
        : (entities.data?.names.get(target.entityId) ?? `#${target.entityId}`);
    const category =
      target.kind === 'needs-payee' ? entities.data?.categories.get(target.entityId) : undefined;
    attentionItems.push({
      id: `orphaned:${group.payeeId}`,
      tone: 'warning',
      title: t('miningTax.attention.orphanedPaidTo', { count, name }),
      detail,
      action:
        target.kind === 'payee' ? (
          <Button size="sm" onClick={() => void reassign(group, target.payees[0]!)}>
            {t('miningTax.attention.orphanedReassign', { name })}
          </Button>
        ) : (
          <Button
            size="sm"
            aria-disabled={entities.status !== 'ready' || undefined}
            onClick={() => {
              if (entities.status !== 'ready') return;
              setRecreate({
                group,
                entityId: target.entityId,
                name,
                kind:
                  category !== undefined && ENTITY_KINDS.has(category)
                    ? (category as RecreateTarget['kind'])
                    : undefined,
              });
            }}
          >
            {t('miningTax.attention.orphanedRecreate')}
          </Button>
        ),
    });
  }
  if (unmatched.length > 0) {
    const ids = new Set(unmatched.flatMap((g) => g.assignments.map((a) => a.id)));
    attentionItems.push({
      id: 'orphaned:unmatched',
      tone: 'warning',
      title: t('miningTax.attention.orphanedUnknown', { count: ids.size }),
      detail,
      action: (
        <Button size="sm" onClick={() => setChangeRows(rowsOf(ids))}>
          {t('miningTax.attention.orphanedAssign')}
        </Button>
      ),
    });
  }

  const dialogs: ReactNode = (
    <>
      {changeRows && (
        <ChangePayeeDialog
          rows={changeRows}
          payees={pickablePayees}
          pricesFor={pricesFor}
          onClose={() => setChangeRows(null)}
          onChanged={changed}
        />
      )}
      {recreate && (
        <RecreatePayeeDialog
          target={recreate}
          onClose={() => setRecreate(null)}
          onRecreated={(receipt, payee) => {
            refresh();
            setToast({
              message: t('miningTax.orphaned.recreated', {
                name: payee.name,
                count: recreate.group.assignments.length,
              }),
              onUndo: () => void undoAll([receipt]),
            });
          }}
        />
      )}
    </>
  );

  return {
    isOrphaned,
    hasOrphans: groups.length > 0,
    attentionItems,
    openChangePayee: setChangeRows,
    dialogs,
  };
}
