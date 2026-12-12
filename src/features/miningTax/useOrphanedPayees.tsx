import { useCallback, useId, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { resolveCategories, resolveNames } from '@/features/character/names';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { AttentionItem } from './AttentionStrip';
import type { ChangePayeeRequest } from './ChangePayeeDialog';
import { allMembers, type DisplayRow } from './groupRows';
import {
  changePayee,
  dismissOrphaned,
  undoDismissOrphaned,
  type PayeeChangeReceipt,
} from './ledgerActions';
import { OrphanEntryList, type OrphanEntryNames } from './OrphanEntryList';
import { findOrphanGroups, type OrphanGroup } from './orphanedPayees';
import { OrphanedPayeeDialogs } from './OrphanedPayeeDialogs';
import { isNewPayeeKind } from './payeeLookup';
import type { MadePayment } from './paymentLinks';
import type { RecreateTarget } from './RecreatePayeeDialog';
import { useAutoReconnect } from './useAutoReconnect';
import type { TaxToast } from './useContinuations';

interface Args {
  ready: boolean;
  personalRows: readonly DisplayRow[];
  allPayees: readonly PayeeRecord[];
  knownPayeeIds: ReadonlySet<string>;
  pickablePayees: readonly PayeeRecord[];
  links: readonly PayeePaymentLink[];
  madePayments: readonly MadePayment[];
  isBookOwned: (payeeId: string) => boolean;
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  systemNames: ReadonlyMap<number, string>;
  refresh: () => void;
  setToast: (toast: TaxToast) => void;
}

const NO_GROUPS: OrphanGroup[] = [];

export function useOrphanedPayees({
  ready,
  personalRows,
  allPayees,
  knownPayeeIds,
  pickablePayees,
  links,
  madePayments,
  isBookOwned,
  pricesFor,
  systemNames,
  refresh,
  setToast,
}: Args) {
  const { t } = useTranslation();
  const reasonId = useId();
  const [changeRequest, setChangeRequest] = useState<ChangePayeeRequest | null>(null);
  const [recreate, setRecreate] = useState<RecreateTarget | null>(null);
  const [assignOrphans, setAssignOrphans] = useState<readonly MiningTaxAssignmentRecord[] | null>(
    null
  );

  const groups = useMemo(
    () =>
      ready
        ? findOrphanGroups(
            {
              assignments: personalRows.flatMap((dr) => allMembers(dr).map((m) => m.assignment)),
              payees: allPayees,
              links,
              payments: madePayments,
            },
            knownPayeeIds
          )
        : NO_GROUPS,
    [ready, personalRows, allPayees, links, madePayments, knownPayeeIds]
  );
  const { settled, reconnecting, undo } = useAutoReconnect({
    groups,
    isBookOwned,
    payments: madePayments,
    refresh,
    setToast,
  });

  const pending = useMemo(() => {
    if (!settled) return NO_GROUPS;
    const busy = new Set(reconnecting.map((g) => g.payeeId));
    return groups.filter((g) => !busy.has(g.payeeId));
  }, [settled, groups, reconnecting]);
  const entityKey = [
    ...new Set(
      pending.flatMap((g) => (g.target.kind === 'needs-payee' ? [g.target.entityId] : []))
    ),
  ]
    .sort()
    .join(',');
  const [nameAttempt, retryNames] = useReducer((n: number) => n + 1, 0);
  const entities = useKeyedLoad(
    entityKey === '' ? null : `${entityKey}@${nameAttempt}`,
    useCallback(async () => {
      const ids = entityKey.split(',').map(Number);
      const [names, categories] = await Promise.all([resolveNames(ids), resolveCategories(ids)]);
      return { names, categories };
    }, [entityKey])
  );

  const names = useMemo(
    (): OrphanEntryNames => ({
      systemNames,
      characterNames: new Map(personalRows.map((dr) => [dr.row.characterId, dr.row.characterName])),
    }),
    [systemNames, personalRows]
  );

  const dismissOrphans = useCallback(
    async (assignments: readonly MiningTaxAssignmentRecord[]) => {
      const result = await dismissOrphaned(assignments);
      if (!result.ok || result.value.dismissed.length === 0) return result;
      refresh();
      setToast({
        message: t('miningTax.attention.orphanedDismissed', {
          count: result.value.dismissed.length,
        }),
        onUndo: () =>
          void undoDismissOrphaned(result.value).then((undone) =>
            undone.ok ? refresh() : setToast({ message: t('miningTax.saveFailed') })
          ),
      });
      return result;
    },
    [refresh, setToast, t]
  );

  const changed = useCallback(
    (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => {
      refresh();
      setToast({
        message: t('miningTax.changePayee.done', { count, name: payee.name }),
        onUndo: () => void undo([receipt]),
      });
    },
    [refresh, setToast, t, undo]
  );

  const attentionItems = useMemo((): AttentionItem[] => {
    const reassign = async (group: OrphanGroup, payee: PayeeRecord) => {
      const result = await changePayee(payee, {
        assignments: group.assignments,
        onlyDeletedPayees: true,
        payments: madePayments,
      });
      if (!result.ok) return setToast({ message: t('miningTax.saveFailed') });
      changed(result.value, payee, result.value.originals.length);
    };
    const detailFor = (assignments: readonly MiningTaxAssignmentRecord[]) => (
      <>
        <p>{t('miningTax.attention.orphanedDetail')}</p>
        <OrphanEntryList
          entries={assignments}
          names={names}
          label={t('miningTax.attention.orphanedEntriesLabel')}
        />
      </>
    );
    const dismissButton = (assignments: readonly MiningTaxAssignmentRecord[]) => (
      <Button
        size="sm"
        onClick={async () => {
          const result = await dismissOrphans(assignments);
          if (!result.ok) setToast({ message: t('miningTax.saveFailed') });
        }}
      >
        {t('miningTax.attention.orphanedDismiss', { count: assignments.length })}
      </Button>
    );
    const items: AttentionItem[] = pending.flatMap((group): AttentionItem[] => {
      const { target } = group;
      if (target.kind === 'unmatched') return [];
      const count = group.assignments.length;
      if (target.kind === 'payee') {
        const payee = target.payees[0]!;
        return [
          {
            id: `orphaned:${group.payeeId}`,
            tone: 'warning',
            title: t('miningTax.attention.orphanedPaidTo', { count, name: payee.name }),
            detail: detailFor(group.assignments),
            action: (
              <>
                <Button size="sm" onClick={() => void reassign(group, payee)}>
                  {t('miningTax.attention.orphanedReassign', { name: payee.name })}
                </Button>
                {dismissButton(group.assignments)}
              </>
            ),
          },
        ];
      }
      const resolved = entities.data?.names.get(target.entityId);
      const name = resolved ?? t('miningTax.orphaned.unknownEntity', { id: target.entityId });
      const category = entities.data?.categories.get(target.entityId);
      const lookupFailed = entities.status !== 'loading' && resolved === undefined;
      const lookupReasonId = `${reasonId}-${group.payeeId}`;
      return [
        {
          id: `orphaned:${group.payeeId}`,
          tone: 'warning',
          title: t('miningTax.attention.orphanedPaidTo', { count, name }),
          detail: (
            <>
              {lookupFailed && (
                <p id={lookupReasonId}>{t('miningTax.orphaned.nameLookupFailed')}</p>
              )}
              {detailFor(group.assignments)}
            </>
          ),
          action: (
            <>
              <Button
                size="sm"
                loading={entities.status === 'loading'}
                aria-disabled={resolved === undefined || undefined}
                aria-describedby={lookupFailed ? lookupReasonId : undefined}
                onClick={() =>
                  resolved !== undefined &&
                  setRecreate({
                    group,
                    entityId: target.entityId,
                    name: resolved,
                    kind: isNewPayeeKind(category) ? category : undefined,
                  })
                }
              >
                {t('miningTax.attention.orphanedRecreate')}
              </Button>
              {lookupFailed && (
                <Button size="sm" onClick={retryNames}>
                  {t('common.retry')}
                </Button>
              )}
              {dismissButton(group.assignments)}
            </>
          ),
        },
      ];
    });
    const orphans = pending.flatMap((g) => (g.target.kind === 'unmatched' ? g.assignments : []));
    const unmatched = new Set(orphans.map((a) => a.id));
    if (unmatched.size > 0) {
      items.push({
        id: 'orphaned:unmatched',
        tone: 'warning',
        title: t('miningTax.attention.orphanedUnknown', { count: unmatched.size }),
        detail: detailFor(orphans),
        action: (
          <>
            <Button size="sm" onClick={() => setAssignOrphans(orphans)}>
              {t('miningTax.attention.orphanedAssign')}
            </Button>
            {dismissButton(orphans)}
          </>
        ),
      });
    }
    return items;
  }, [pending, entities, madePayments, changed, dismissOrphans, names, reasonId, setToast, t]);

  const openChangePayee = useCallback(
    (rows: readonly DisplayRow[]) => setChangeRequest({ rows, onlyDeletedPayees: false }),
    []
  );

  const dialogs = (
    <OrphanedPayeeDialogs
      changeRequest={changeRequest}
      recreate={recreate}
      assignOrphans={assignOrphans}
      names={names}
      onDismissOrphans={dismissOrphans}
      onCloseAssignOrphans={() => setAssignOrphans(null)}
      payees={pickablePayees}
      payments={madePayments}
      pricesFor={pricesFor}
      onCloseChange={() => setChangeRequest(null)}
      onCloseRecreate={() => setRecreate(null)}
      onChanged={changed}
      onRecreated={(payee, count) => {
        refresh();
        setToast({ message: t('miningTax.orphaned.recreated', { name: payee.name, count }) });
      }}
    />
  );

  return { attentionItems, openChangePayee, dialogs };
}
