import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useTableExport } from '@/components/ui/useTableExport';
import { useColumnVisibility } from '@/lib/columnVisibility';
import { useUrlSort } from '@/lib/useUrlState';
import type { DisplayRow } from '@/features/miningTax/groupRows';
import { statusColumnWidthClass } from '@/features/miningTax/statusColumnWidth';
import { characterColumnWidthClass } from '@/features/miningTax/characterColumnWidth';
import {
  dateColumnWidthClass,
  MAX_ORE_ICONS,
  oreColumnWidthClass,
  type TaxColumnWidths,
} from '@/features/miningTax/taxColumnWidths';
import { expandCombinedRows } from '@/features/miningTax/groupRows';
import { taxCsvColumns } from '@/features/miningTax/taxCsv';
import { dateLabel, oreTypeIdsOf, taxOwedOf } from '@/features/miningTax/taxRowFormat';
import { statusLabel, useTaxColumns } from '@/features/miningTax/useTaxColumns';
import { TAX_COLUMN_IDS, useVisibleTaxColumns } from './taxColumns';
import { TAX_DEFAULT_SORT } from './useTaxUrlFilters';

type TaxColumnsInput = Parameters<typeof useTaxColumns>[0];

interface Args extends Pick<
  TaxColumnsInput,
  | 'isPhone'
  | 'showOreColumn'
  | 'showValueColumn'
  | 'showOpenSelectColumn'
  | 'showHistorySelectColumn'
  | 'typeNames'
  | 'systemSecurity'
  | 'selection'
  | 'isSelectable'
  | 'expandedCombined'
  | 'toggleRowSelected'
  | 'toggleCombinedExpanded'
  | 'estimatedValueOf'
  | 'systemName'
  | 'payeeDisplayName'
  | 'corpStateLabel'
> {
  visibleRows: readonly DisplayRow[];
}

export function useTaxTables({
  visibleRows,
  corpStateLabel,
  estimatedValueOf,
  systemName,
  payeeDisplayName,
  ...columnInput
}: Args) {
  const { t } = useTranslation();

  const showCharacterColumn = new Set(visibleRows.map((dr) => dr.row.characterId)).size > 1;

  const widths = useMemo<TaxColumnWidths>(
    () => ({
      character: characterColumnWidthClass(visibleRows.map((dr) => dr.row.characterName)),
      date: dateColumnWidthClass(visibleRows.some((dr) => dr.groupMembers)),
      ore: oreColumnWidthClass(
        visibleRows.map((dr) => (dr.groupMembers ? MAX_ORE_ICONS : oreTypeIdsOf(dr).length))
      ),
      status: statusColumnWidthClass(
        visibleRows.map((dr) => ({
          text: dr.corp ? corpStateLabel(dr.corp) : statusLabel(t, dr.status),
          marked: dr.corp?.kind === 'row' && Boolean(dr.corp.view.overlap),
        }))
      ),
    }),
    [visibleRows, corpStateLabel, t]
  );

  const { visible: visibleColumns } = useColumnVisibility(useVisibleTaxColumns, TAX_COLUMN_IDS);
  const { allColumns, openColumns, historyColumns } = useTaxColumns({
    ...columnInput,
    visibleColumns,
    showCharacterColumn,
    estimatedValueOf,
    systemName,
    payeeDisplayName,
    corpStateLabel,
    widths,
  });

  const taxSort = useUrlSort(
    'tax.sort',
    TAX_DEFAULT_SORT,
    openColumns.map((c) => c.id)
  );
  const historySort = useUrlSort(
    'tax.historySort',
    TAX_DEFAULT_SORT,
    historyColumns.map((c) => c.id)
  );

  const csvColumns = useMemo(
    () =>
      taxCsvColumns(t, {
        oreName: (typeId) => columnInput.typeNames?.get(typeId) ?? `#${typeId}`,
        securityOf: (dr) => columnInput.systemSecurity?.get(dr.row.entry.solarSystemId),
        dateLabel,
        systemName,
        payeeName: (dr) => (dr.assignment ? payeeDisplayName(dr) : null),
        estimatedValue: estimatedValueOf,
        taxOwed: (dr) =>
          dr.assignment && !(dr.corp?.kind === 'row' && dr.corp.view.taxOwed === null)
            ? taxOwedOf(dr)
            : null,
        statusLabel: (dr) => (dr.corp ? corpStateLabel(dr.corp) : undefined),
      }),
    [
      t,
      columnInput.typeNames,
      columnInput.systemSecurity,
      systemName,
      payeeDisplayName,
      estimatedValueOf,
      corpStateLabel,
    ]
  );
  const baseExport = useTableExport({
    surface: 'mining-tax',
    rows: visibleRows,
    columns: csvColumns,
    source: 'sorted-rows',
  });
  const taxExport = useMemo(() => {
    const getRows = () => expandCombinedRows(baseExport.getRows());
    return {
      ...baseExport,
      getRows,
      tableProps: {
        ...baseExport.tableProps,
        exportable: { ...baseExport.tableProps.exportable, getRows },
      },
    };
  }, [baseExport]);

  return {
    showCharacterColumn,
    allColumns,
    openColumns,
    historyColumns,
    taxSort,
    historySort,
    taxExport,
  };
}
