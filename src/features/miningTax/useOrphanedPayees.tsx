import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { PayeeRecord } from '@/db';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { resolveCategories, resolveNames } from '@/features/character/names';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { AttentionItem } from './AttentionStrip';
import type { ChangePayeeRequest } from './ChangePayeeDialog';
import { allMembers, type DisplayRow } from './groupRows';
import { changePayee, type PayeeChangeReceipt } from './ledgerActions';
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
  isOrphaned: (dr: DisplayRow) => boolean;
  pickablePayees: readonly PayeeRecord[];
  links: readonly PayeePaymentLink[];
  madePayments: readonly MadePayment[];
  isBookOwned: (payeeId: string) => boolean;
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  refresh: () => void;
  setToast: (toast: TaxToast) => void;
}

const NO_GROUPS: OrphanGroup[] = [];

export function useOrphanedPayees({
  ready,
  personalRows,
  allPayees,
  knownPayeeIds,
  isOrphaned,
  pickablePayees,
  links,
  madePayments,
  isBookOwned,
  pricesFor,
  refresh,
  setToast,
}: Args) {
  const { t } = useTranslation();
  const [changeRequest, setChangeRequest] = useState<ChangePayeeRequest | null>(null);
  const [recreate, setRecreate] = useState<RecreateTarget | null>(null);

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
  const entities = useKeyedLoad(
    entityKey === '' ? null : entityKey,
    useCallback(async () => {
      const ids = entityKey.split(',').map(Number);
      const [names, categories] = await Promise.all([resolveNames(ids), resolveCategories(ids)]);
      return { names, categories };
    }, [entityKey])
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
    const detail = <p>{t('miningTax.attention.orphanedDetail')}</p>;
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
            detail,
            action: (
              <Button size="sm" onClick={() => void reassign(group, payee)}>
                {t('miningTax.attention.orphanedReassign', { name: payee.name })}
              </Button>
            ),
          },
        ];
      }
      const name =
        entities.data?.names.get(target.entityId) ??
        t('miningTax.orphaned.unknownEntity', { id: target.entityId });
      const category = entities.data?.categories.get(target.entityId);
      return [
        {
          id: `orphaned:${group.payeeId}`,
          tone: 'warning',
          title: t('miningTax.attention.orphanedPaidTo', { count, name }),
          detail,
          action: (
            <Button
              size="sm"
              loading={entities.status === 'loading'}
              aria-disabled={entities.status !== 'ready' || undefined}
              onClick={() =>
                entities.status === 'ready' &&
                setRecreate({
                  group,
                  entityId: target.entityId,
                  name,
                  kind: isNewPayeeKind(category) ? category : undefined,
                })
              }
            >
              {t('miningTax.attention.orphanedRecreate')}
            </Button>
          ),
        },
      ];
    });
    const unmatched = new Set(
      pending.flatMap((g) => (g.target.kind === 'unmatched' ? g.assignments.map((a) => a.id) : []))
    );
    if (unmatched.size > 0) {
      const rows = personalRows.filter((dr) =>
        allMembers(dr).some((m) => unmatched.has(m.assignment.id))
      );
      items.push({
        id: 'orphaned:unmatched',
        tone: 'warning',
        title: t('miningTax.attention.orphanedUnknown', { count: unmatched.size }),
        detail,
        action: (
          <Button size="sm" onClick={() => setChangeRequest({ rows, onlyDeletedPayees: true })}>
            {t('miningTax.attention.orphanedAssign')}
          </Button>
        ),
      });
    }
    return items;
  }, [pending, entities, personalRows, madePayments, changed, setToast, t]);

  const openChangePayee = useCallback(
    (rows: readonly DisplayRow[]) => setChangeRequest({ rows, onlyDeletedPayees: false }),
    []
  );

  const dialogs = (
    <OrphanedPayeeDialogs
      changeRequest={changeRequest}
      recreate={recreate}
      payees={pickablePayees}
      payments={madePayments}
      isOrphaned={isOrphaned}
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
