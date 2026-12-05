import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DisplayRow, GroupMember } from '@/features/miningTax/groupRows';
import {
  combineEligibility,
  dismissableRows,
  isSelectableRow,
  settleUpMembers,
} from '@/features/miningTax/selection';
import type { SettleUpRow } from '@/features/miningTax/SettleUpDialog';
import type { TaxDialogActions } from '@/features/miningTax/useTaxDialogs';
import { useStickyClearance } from '@/lib/useStickyClearance';

export function useTaxSelection(
  rows: readonly DisplayRow[],
  isOrphaned: (dr: DisplayRow) => boolean,
  settleUpRowsFor: (members: readonly GroupMember[]) => SettleUpRow[],
  actions: TaxDialogActions
) {
  const { t } = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());

  const isSelectable = useCallback(
    (dr: DisplayRow) => isSelectableRow(dr, isOrphaned(dr)),
    [isOrphaned]
  );
  const selectedRows = useMemo(
    () => rows.filter((dr) => selection.has(dr.key) && isSelectable(dr)),
    [rows, selection, isSelectable]
  );
  useStickyClearance(toolbarRef, 'selection-toolbar', {
    enabled: selectedRows.length > 0,
  });

  const selectedSettleUpRows: SettleUpRow[] = useMemo(
    () => settleUpRowsFor(settleUpMembers(selectedRows, isOrphaned)),
    [selectedRows, settleUpRowsFor, isOrphaned]
  );

  const combine = useMemo(
    () => combineEligibility(selectedRows, isOrphaned),
    [selectedRows, isOrphaned]
  );
  const dismissTargets = useMemo(() => dismissableRows(selectedRows), [selectedRows]);

  function handleCombineSelected() {
    if (!combine.ok) return;
    const [primary, ...rest] = combine.rows;
    actions.combineSelected(primary, rest);
  }

  const toggleRowSelected = useCallback((key: string) => {
    setSelection((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelection(new Set()), []);

  const selectableVisible = rows.filter(isSelectable);

  const selectedPayeeIds = [...new Set(selectedSettleUpRows.map((r) => r.assignment.payeeId))];
  const linkSelectedBlocked =
    selectedSettleUpRows.length === 0
      ? t('miningTax.settleUpBlockedHint')
      : selectedPayeeIds.length > 1
        ? t('miningTax.linkPaymentOnePayeeHint')
        : null;

  return {
    toolbarRef,
    selection,
    setSelection,
    selectedRows,
    selectedSettleUpRows,
    selectedPayeeIds,
    linkSelectedBlocked,
    selectableVisible,
    isSelectable,
    combine,
    dismissTargets,
    handleCombineSelected,
    toggleRowSelected,
    clearSelection,
  };
}
