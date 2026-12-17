import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Eyebrow, IconButton, IskAmount, TypeIcon } from '@/components/ui';
import { ColumnPickerMenu } from '@/components/ui/ColumnPickerMenu';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { DataTable, type DataTableColumn, type DataTableSort } from '@/components/ui/DataTable';
import type { DataTableGroupBy } from '@/components/ui/dataTableTypes';
import * as Icon from '@/components/ui/icons';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { TableScroll } from '@/components/ui/TableScroll';
import { useTableExport } from '@/components/ui/useTableExport';
import { statDirection, type StatChangeKey } from '@/engine/fittings/fittingStatFields';
import {
  MAX_PICKED,
  changedStatKeys,
  foldedChanges,
  statChangeFor,
  statChanges,
  statDeltaValue,
  type OwnAttributeRow,
} from '@/engine/fittings/variationTable';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { useCompareAttributes } from '@/features/market/useCompareAttributes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useIsPhone } from '@/lib/useIsPhone';
import { cx } from '@/lib/cx';
import { fixed1 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import { fittingVariationsCsvColumns, swapChangeLabel } from './fittingVariationsCsv';
import { OwnAttributeCell } from './OwnAttributeCell';
import { ownAttributeRows } from './ownAttributes';
import { StatDelta } from './StatDelta';
import { useHiddenVariationColumns } from './variationColumnsSetting';
import type { VariationRow } from './useModuleVariations';
import type { VariationView, VariationViewAction } from './variationView';

export interface FittingVariationsPanelProps {
  fittedTypeId: number;
  fittedName: string;
  rows: readonly VariationRow[];
  onSelect: (typeId: number) => void;
  onRetry: () => void;
  view: VariationView;
  dispatch: (action: VariationViewAction) => void;
}

function FitsCell({ row, t }: { row: VariationRow; t: Translate }) {
  if (row.failed)
    return <span className="text-text-dim">{t('fittings.variations.fitsUnknown')}</span>;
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
  return (
    <span className="text-text-dim" data-dense-omit>
      —
    </span>
  );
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
  if (row.delta === null)
    return <span className="text-text-dim">{row.failed ? '—' : t('common.loading')}</span>;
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

function differsFromFitted(attr: OwnAttributeRow, typeId: number, fittedTypeId: number): boolean {
  const cell = attr.cells.get(typeId);
  const fitted = attr.cells.get(fittedTypeId);
  return cell?.value !== fitted?.value || cell?.displayValue !== fitted?.displayValue;
}

function PhoneTile({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx('min-w-0', wide && 'col-span-2')}>
      <Eyebrow as="dt" className="break-words">
        {label}
      </Eyebrow>
      <dd className="text-xs break-words">{children}</dd>
    </div>
  );
}

function PhoneTileGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-2 border-t border-line pt-1.5 first:mt-0 first:border-t-0 first:pt-0">
      <p className="mb-1 text-xs font-semibold text-text">{title}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">{children}</dl>
    </div>
  );
}

function PhoneChanges({
  row,
  ownRows,
  fittedTypeId,
  columns,
  foldAgainst,
  t,
}: {
  row: VariationRow;
  ownRows: readonly OwnAttributeRow[];
  fittedTypeId: number;
  columns: readonly StatChangeKey[];
  foldAgainst: readonly StatChangeKey[];
  t: Translate;
}) {
  const isText = (attr: OwnAttributeRow) => attr.cells.get(row.typeId)?.displayValue !== undefined;
  const changed = ownRows.filter(
    (attr) => attr.cells.has(row.typeId) && differsFromFitted(attr, row.typeId, fittedTypeId)
  );
  const own = [...changed.filter((attr) => !isText(attr)), ...changed.filter(isText)];
  const folded = row.delta === null ? [] : foldedChanges(row.delta, foldAgainst);
  const fitChanges =
    row.delta === null
      ? []
      : statChanges(row.delta).filter((change) => columns.includes(change.key));
  const settled = row.delta !== null || row.failed;
  if (settled && fitChanges.length === 0 && own.length === 0 && folded.length === 0) {
    return null;
  }
  return (
    <div className="rounded-xs border border-line bg-bg/40 px-2 py-1.5">
      {!settled ? (
        <p className="text-xs text-text-dim">{t('common.loading')}</p>
      ) : (
        fitChanges.length > 0 && (
          <PhoneTileGroup title={t('fittings.variations.yourFit')}>
            {fitChanges.map((change) => (
              <PhoneTile key={change.key} label={t(`fittings.compare.stat.${change.key}`)}>
                <StatDelta change={change} />
              </PhoneTile>
            ))}
          </PhoneTileGroup>
        )
      )}
      {own.length > 0 && (
        <PhoneTileGroup title={t('fittings.variations.thisModule')}>
          {own.map((attr) => (
            <PhoneTile key={attr.key} label={attr.name} wide={isText(attr)}>
              <OwnAttributeCell row={attr} typeId={row.typeId} fittedTypeId={fittedTypeId} wrap />
            </PhoneTile>
          ))}
        </PhoneTileGroup>
      )}
      {folded.length > 0 && <FoldedChangesCell row={row} columns={foldAgainst} t={t} />}
    </div>
  );
}

const PHONE_SORT_COLUMNS = new Set(['name', 'fits', 'price']);

const TIER_GROUPS: DataTableGroupBy<VariationRow> = {
  key: (row) => String(row.metaGroupId),
  renderHeader: (group) => group[0]?.metaGroupName ?? '',
  groupCompare: (a, b) => (a[0]?.metaGroupId ?? 0) - (b[0]?.metaGroupId ?? 0),
  defaultExpanded: () => true,
  allWidths: true,
  minSize: 1,
};

export function FittingVariationsPanel({
  fittedTypeId,
  fittedName,
  rows,
  onSelect,
  onRetry,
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
  const items = useMemo(
    () => [
      { typeId: fittedTypeId, itemName: fittedName },
      ...rows.map((row) => ({ typeId: row.typeId, itemName: row.name })),
    ],
    [fittedTypeId, fittedName, rows]
  );
  const own = useCompareAttributes(items, rows.length > 0);
  const shownTypeIds = useMemo(
    () => [fittedTypeId, ...visible.map((row) => row.typeId)],
    [fittedTypeId, visible]
  );
  const ownRows = useMemo(() => ownAttributeRows(own.data, shownTypeIds), [own.data, shownTypeIds]);
  const statKeys = useMemo(() => changedStatKeys(visible.map((row) => row.delta)), [visible]);
  const hiddenColumns = useHiddenVariationColumns((state) => state.value);
  const setHiddenColumns = useHiddenVariationColumns((state) => state.setValue);
  useHydratedStore(useHiddenVariationColumns);
  const shows = (id: string) => !hiddenColumns.includes(id);
  const shownOwnRows = ownRows.filter((attr) => shows(attr.key));
  const shownStatKeys = statKeys.filter((key) => shows(`stat:${key}`));
  const csvColumns = useMemo(() => fittingVariationsCsvColumns(t, ownRows), [t, ownRows]);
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
    stackEdge: 'start',
    headerContent: <span className="sr-only">{t('fittings.variations.pick')}</span>,
    width: '2rem',
    render: (row) => {
      const ticked = view.picked.includes(row.typeId);
      return (
        <label className={touchCheckboxLabelClassName}>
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
        </label>
      );
    },
  };

  const nameColumn: DataTableColumn<VariationRow> = {
    id: 'name',
    header: t('fittings.variations.name'),
    primary: true,
    stickyStart: true,
    sortValue: (row) => row.name,
    render: (row) => (
      <span className="flex items-center gap-1.5 font-medium">
        <TypeIcon typeId={row.typeId} size={32} className="h-4 w-4 shrink-0" />
        <span className={entityLinkClassName('min-w-0 truncate')}>{row.name}</span>
        {!phone && (
          <span className="shrink-0 text-[0.6875rem] text-text-dim">{row.metaGroupName}</span>
        )}
      </span>
    ),
  };

  const grouped = sort === null || !PHONE_SORT_COLUMNS.has(sort.columnId);
  const tierColumn: DataTableColumn<VariationRow> = {
    id: 'tier',
    header: t('fittings.variations.tier'),
    render: (row) =>
      grouped ? <span data-dense-omit>{row.metaGroupName}</span> : row.metaGroupName,
  };

  const phoneChangesColumn: DataTableColumn<VariationRow> = {
    id: 'changes',
    header: t('fittings.variations.changes'),
    stackEdge: 'below',
    render: (row) => (
      <PhoneChanges
        row={row}
        ownRows={shownOwnRows}
        fittedTypeId={fittedTypeId}
        columns={shownStatKeys}
        foldAgainst={statKeys}
        t={t}
      />
    ),
  };

  const ownColumns: DataTableColumn<VariationRow>[] = ownRows.map((attr) => ({
    id: attr.key,
    header: attr.name,
    sortValue: (row) => {
      const cell = attr.cells.get(row.typeId);
      return cell?.displayValue ?? cell?.value;
    },
    render: (row) => (
      <OwnAttributeCell row={attr} typeId={row.typeId} fittedTypeId={fittedTypeId} />
    ),
  }));

  const statColumns: DataTableColumn<VariationRow>[] = statKeys.map((key) => ({
    id: `stat:${key}`,
    header: t(`fittings.compare.stat.${key}`),
    sortFirst: statDirection(key) === 'lower' ? 'asc' : 'desc',
    sortValue: (row) => {
      if (row.delta === null) return undefined;
      const change = statChangeFor(row.delta, key);
      return change ? statDeltaValue(change) : 0;
    },
    render: (row) => {
      if (row.delta === null)
        return <span className="text-text-dim">{row.failed ? '—' : t('common.loading')}</span>;
      const change = statChangeFor(row.delta, key);
      return change ? <StatDelta change={change} /> : <span className="text-text-dim">—</span>;
    },
  }));

  const moreColumn: DataTableColumn<VariationRow> = {
    id: 'more',
    header: t('fittings.variations.otherChanges'),
    render: (row) => <FoldedChangesCell row={row} columns={statKeys} t={t} />,
  };
  const hasFolded = visible.some(
    (row) => row.delta !== null && foldedChanges(row.delta, statKeys).length > 0
  );

  const pickable = [...ownColumns, ...statColumns];
  const pickableIds = pickable.map((column) => column.id);
  const columnsById = Object.fromEntries(pickable.map((column) => [column.id, column]));
  function toggleColumn(id: string) {
    void setHiddenColumns(
      hiddenColumns.includes(id)
        ? hiddenColumns.filter((hidden) => hidden !== id)
        : [...hiddenColumns, id]
    );
  }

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
    cardCorner: true,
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

  const tableColumns = phone
    ? [
        tickColumn,
        nameColumn,
        tierColumn,
        fitsColumn,
        priceColumn,
        removeColumn,
        phoneChangesColumn,
      ]
    : [
        tickColumn,
        nameColumn,
        ...pickable.filter((column) => shows(column.id)),
        ...(hasFolded ? [moreColumn] : []),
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
        <div className="flex items-center gap-1">
          {own.loading && (
            <span className="text-xs text-text-dim">
              {t('fittings.variations.ownStatsLoading')}
            </span>
          )}
          {own.error && (
            <span className="text-xs text-danger">{t('fittings.variations.attributesFailed')}</span>
          )}
          {pickableIds.length > 0 && (
            <ColumnPickerMenu
              rows={visible}
              available={pickableIds}
              visible={pickableIds.filter(shows)}
              columnsById={columnsById}
              onToggle={toggleColumn}
              onReset={() => void setHiddenColumns([])}
              resetLabel={t('common.resetColumns')}
              buttonLabel={t('common.columnsButton')}
              menuTitle={t('common.columnsMenuTitle')}
              size="sm"
            />
          )}
          <TableActionsMenu name={t('fittings.variations.title')} tableExport={tableExport} />
        </div>
      </div>
      {rows.some((row) => row.failed) && (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-xs text-danger">
          <span>{t('fittings.variations.compareFailed')}</span>
          <Button size="sm" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        </p>
      )}
      <TableScroll>
        <DataTable
          hideEmptyColumns
          {...tableExport.tableProps}
          columns={tableColumns}
          rows={visible}
          rowKey={(row) => row.typeId}
          label={t('fittings.variations.title')}
          density="compact"
          stackLayout="dense"
          className="dt-dense-tight"
          mobileSort
          sort={activeSort}
          onSortChange={setSort}
          groupBy={activeSort === null ? TIER_GROUPS : undefined}
          onRowClick={(row) => onSelect(row.typeId)}
          rowContextMenu={rowContextMenu}
        />
      </TableScroll>
    </div>
  );
}
