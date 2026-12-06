import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, IconButton, IskAmount, TypeIcon } from '@/components/ui';
import { DataTable, type DataTableColumn, type DataTableSort } from '@/components/ui/DataTable';
import type { DataTableGroupBy } from '@/components/ui/dataTableTypes';
import * as Icon from '@/components/ui/icons';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { statDirection, type StatChangeKey } from '@/engine/fittings/fittingStatFields';
import {
  MAX_PICKED,
  foldedChanges,
  statChangeFor,
  statChanges,
  statDeltaValue,
  variationColumns,
} from '@/engine/fittings/variationTable';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { useIsPhone } from '@/lib/useIsPhone';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { fittingVariationsCsvColumns, swapChangeLabel } from './fittingVariationsCsv';
import { StatDelta } from './StatDelta';
import type { VariationRow } from './useModuleVariations';
import type { VariationView, VariationViewAction } from './variationView';

export interface FittingVariationsPanelProps {
  rows: readonly VariationRow[];
  onSelect: (typeId: number) => void;
  view: VariationView;
  dispatch: (action: VariationViewAction) => void;
}

function FitsCell({ row, t }: { row: VariationRow; t: Translate }) {
  if (row.fits === null || row.canFly === null) {
    return <span className="text-text-dim">{t('common.loading')}</span>;
  }
  if (!row.fits) {
    return (
      <span className="text-danger">
        {row.overage
          ? t('fittings.variations.stillOverBy', {
              amount: fixed1(row.overage.amount),
              resource: t(`fittings.list.${row.overage.resource}`),
            })
          : t('fittings.variations.fitsNo')}
      </span>
    );
  }
  if (!row.canFly) return <span className="text-danger">{t('fittings.variations.canFlyNo')}</span>;
  return <span className="text-text-dim">—</span>;
}

function FoldedChangesCell({
  row,
  columns,
  t,
}: {
  row: VariationRow;
  columns: readonly StatChangeKey[];
  t: Translate;
}) {
  const [open, setOpen] = useState(false);
  if (row.delta === null) return <span className="text-text-dim">{t('common.loading')}</span>;
  const folded = foldedChanges(row.delta, columns);
  if (folded.length === 0) return <span className="text-text-dim">—</span>;
  return (
    <div>
      <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open
          ? t('fittings.variations.hideMore')
          : t('fittings.variations.moreCount', { more: folded.length })}
      </Button>
      {open && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {folded.map((change) => (
            <li key={`${change.kind}:${change.change.key}`}>{swapChangeLabel(change, t)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PhoneChanges({
  row,
  columns,
  t,
}: {
  row: VariationRow;
  columns: readonly StatChangeKey[];
  t: Translate;
}) {
  if (row.delta === null) {
    return <span className="text-xs text-text-dim">{t('common.loading')}</span>;
  }
  return (
    <div className="mt-0.5 text-xs">
      <span className="flex flex-wrap gap-x-3">
        {statChanges(row.delta)
          .filter((change) => columns.includes(change.key))
          .map((change) => (
            <span key={change.key} className="whitespace-nowrap">
              <span className="text-text-dim">{t(`fittings.compare.stat.${change.key}`)} </span>
              <StatDelta change={change} />
            </span>
          ))}
      </span>
      <FoldedChangesCell row={row} columns={columns} t={t} />
    </div>
  );
}

const TIER_GROUPS: DataTableGroupBy<VariationRow> = {
  key: (row) => String(row.metaGroupId),
  renderHeader: (group) => group[0]?.metaGroupName ?? '',
  groupCompare: (a, b) => (a[0]?.metaGroupId ?? 0) - (b[0]?.metaGroupId ?? 0),
  defaultExpanded: () => true,
  allWidths: true,
  minSize: 1,
};

export function FittingVariationsPanel({
  rows,
  onSelect,
  view,
  dispatch,
}: FittingVariationsPanelProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const visible = useMemo(
    () => rows.filter((row) => !view.hidden.has(row.typeId)),
    [rows, view.hidden]
  );
  const columns = useMemo(() => variationColumns(visible.map((row) => row.delta)), [visible]);
  const csvColumns = useMemo(() => fittingVariationsCsvColumns(t), [t]);
  const tableExport = useTableExport({
    surface: 'fitting-variations',
    rows: visible,
    columns: csvColumns,
  });

  if (rows.length === 0) {
    return <p className="text-xs text-text-dim">{t('fittings.variations.none')}</p>;
  }

  function rowContextMenu(row: VariationRow, tr: ReactElement) {
    return (
      <ItemContextMenu typeId={row.typeId} itemName={row.name}>
        {tr}
      </ItemContextMenu>
    );
  }

  const tickColumn: DataTableColumn<VariationRow> = {
    id: 'pick',
    header: t('fittings.variations.pick'),
    headerContent: <span className="sr-only">{t('fittings.variations.pick')}</span>,
    width: '2rem',
    render: (row) => {
      const ticked = view.picked.includes(row.typeId);
      return (
        <Checkbox
          aria-label={t('fittings.variations.pickRow', { name: row.name })}
          checked={ticked}
          disabled={!ticked && view.picked.length >= MAX_PICKED}
          title={
            !ticked && view.picked.length >= MAX_PICKED
              ? t('fittings.variations.pickLimit')
              : undefined
          }
          onChange={() => dispatch({ type: 'pick', typeId: row.typeId })}
        />
      );
    },
  };

  const nameColumn: DataTableColumn<VariationRow> = {
    id: 'name',
    header: t('fittings.variations.name'),
    primary: true,
    sortValue: (row) => row.name,
    render: (row) => (
      <div>
        <span className="flex items-center gap-1.5 font-medium">
          <TypeIcon typeId={row.typeId} size={32} className="h-4 w-4 shrink-0" />
          <span className={entityLinkClassName('min-w-0 truncate')}>{row.name}</span>
          <span className="shrink-0 text-[0.6875rem] text-text-dim">{row.metaGroupName}</span>
        </span>
        {phone && <PhoneChanges row={row} columns={columns} t={t} />}
      </div>
    ),
  };

  const statColumns: DataTableColumn<VariationRow>[] = columns.map((key) => ({
    id: `stat:${key}`,
    header: t(`fittings.compare.stat.${key}`),
    phoneHidden: true,
    sortFirst: statDirection(key) === 'lower' ? 'asc' : 'desc',
    sortValue: (row) => {
      if (row.delta === null) return undefined;
      const change = statChangeFor(row.delta, key);
      return change ? statDeltaValue(change) : 0;
    },
    render: (row) => {
      if (row.delta === null) return <span className="text-text-dim">{t('common.loading')}</span>;
      const change = statChangeFor(row.delta, key);
      return change ? <StatDelta change={change} /> : <span className="text-text-dim">—</span>;
    },
  }));

  const moreColumn: DataTableColumn<VariationRow> = {
    id: 'more',
    header: t('fittings.variations.otherChanges'),
    phoneHidden: true,
    render: (row) => <FoldedChangesCell row={row} columns={columns} t={t} />,
  };

  const fitsColumn: DataTableColumn<VariationRow> = {
    id: 'fits',
    header: t('fittings.variations.fits'),
    sortValue: (row) =>
      row.fits === null || row.canFly === null ? undefined : row.fits && row.canFly ? 1 : 0,
    render: (row) => <FitsCell row={row} t={t} />,
  };

  const priceColumn: DataTableColumn<VariationRow> = {
    id: 'price',
    header: t('fittings.variations.price'),
    align: 'right',
    className: 'tabular-nums',
    sortValue: (row) => row.price ?? undefined,
    render: (row) =>
      row.price === null ? (
        <span className="text-text-dim">{t('fittings.variations.priceUnknown')}</span>
      ) : (
        <IskAmount value={row.price} />
      ),
  };

  const removeColumn: DataTableColumn<VariationRow> = {
    id: 'remove',
    header: t('fittings.variations.removeHeader'),
    headerContent: <span className="sr-only">{t('fittings.variations.removeHeader')}</span>,
    width: '2.5rem',
    cardActions: true,
    render: (row) => (
      <IconButton
        variant="plain"
        size="sm"
        icon={<Icon.Close />}
        label={t('fittings.variations.removeRow', { name: row.name })}
        onClick={() => dispatch({ type: 'hide', typeId: row.typeId })}
      />
    ),
  };

  const tableColumns = [
    tickColumn,
    nameColumn,
    ...statColumns,
    moreColumn,
    fitsColumn,
    priceColumn,
    removeColumn,
  ];

  const activeSort =
    sort !== null && tableColumns.some((column) => column.id === sort.columnId) ? sort : null;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-text-dim">
          {t('fittings.variations.showing', { shown: visible.length, total: rows.length })}
          {view.hidden.size > 0 && (
            <>
              {' · '}
              <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'showAll' })}>
                {t('fittings.variations.showAll', { removed: view.hidden.size })}
              </Button>
            </>
          )}
        </p>
        <TableActionsMenu name={t('fittings.variations.title')} tableExport={tableExport} />
      </div>
      <DataTable
        {...tableExport.tableProps}
        columns={tableColumns}
        rows={visible}
        rowKey={(row) => row.typeId}
        label={t('fittings.variations.title')}
        density="compact"
        mobileSort
        sort={activeSort}
        onSortChange={setSort}
        groupBy={activeSort === null ? TIER_GROUPS : undefined}
        onRowClick={(row) => onSelect(row.typeId)}
        rowContextMenu={rowContextMenu}
      />
    </div>
  );
}
