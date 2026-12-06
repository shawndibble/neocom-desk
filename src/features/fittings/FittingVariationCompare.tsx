import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, IskAmount } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import { TableScroll } from '@/components/ui/TableScroll';
import { buildCompareMatrix } from '@/engine/market/attributeCompareMatrix';
import {
  attributeCellDelta,
  changedAttributeRows,
  compareStatKeys,
  statChangeFor,
  type OwnAttributeRow,
} from '@/engine/fittings/variationTable';
import { formatAttributeValue } from '@/features/market/format';
import { useCompareAttributes } from '@/features/market/useCompareAttributes';
import type { CompareCell } from '@/engine/market/attributeCompareMatrix';
import { cx } from '@/lib/cx';
import { StatDelta } from './StatDelta';
import type { VariationRow } from './useModuleVariations';
import type { VariationViewAction } from './variationView';

interface FittingVariationCompareProps {
  fittedTypeId: number;
  fittedName: string;
  rows: readonly VariationRow[];
  dispatch: (action: VariationViewAction) => void;
  onSwap: (typeId: number) => void;
}

function cellText(cell: CompareCell | undefined): string {
  if (!cell) return '—';
  if (cell.displayValue) return cell.displayValue;
  return `${formatAttributeValue(cell.value, cell.unit)}${cell.unit ? ` ${cell.unit}` : ''}`;
}

function AttributeCell({
  row,
  typeId,
  fittedTypeId,
}: {
  row: OwnAttributeRow;
  typeId: number;
  fittedTypeId: number;
}) {
  const delta = attributeCellDelta(row, typeId, fittedTypeId);
  const cell = row.cells.get(typeId);
  return (
    <span className="tabular-nums">
      {cellText(cell)}
      {delta !== null && (
        <span className="ml-1.5 text-xs text-text-dim">
          ({delta > 0 ? '+' : '−'}
          {formatAttributeValue(Math.abs(delta), cell?.unit)})
        </span>
      )}
    </span>
  );
}

export function FittingVariationCompare({
  fittedTypeId,
  fittedName,
  rows,
  dispatch,
  onSwap,
}: FittingVariationCompareProps) {
  const { t } = useTranslation();
  const [items] = useState(() => [
    { typeId: fittedTypeId, itemName: fittedName },
    ...rows.map((row) => ({ typeId: row.typeId, itemName: row.name })),
  ]);
  const { data, loading, error } = useCompareAttributes(items, true);

  const typeIds = useMemo(
    () => [fittedTypeId, ...rows.map((row) => row.typeId)],
    [fittedTypeId, rows]
  );
  const attributeRows = useMemo(() => {
    if (!data) return [];
    const groups = buildCompareMatrix(
      typeIds.map((typeId) => ({
        typeId,
        dogmaAttributes: data.dogmaByTypeId.get(typeId),
        bestSell: null,
      })),
      data.dictionary,
      { worth: '', estimatedPrice: '' },
      data.names
    );
    return changedAttributeRows(groups, typeIds);
  }, [data, typeIds]);
  const statKeys = useMemo(() => compareStatKeys(rows.map((row) => row.delta)), [rows]);

  const sectionRow = (label: string) => (
    <tr>
      <th
        colSpan={rows.length + 2}
        className="sticky left-0 bg-panel-2 px-1.5 py-1 text-left text-xs font-semibold uppercase tracking-wide text-text-dim"
      >
        {label}
      </th>
    </tr>
  );
  const labelCell = 'sticky left-0 z-10 bg-panel p-1.5 text-left text-sm font-normal text-text-dim';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'back' })}>
          {t('fittings.variations.back')}
        </Button>
        <p className="text-xs text-text-dim">{t('fittings.variations.compareHint')}</p>
      </div>
      <TableScroll>
        <table
          aria-label={t('fittings.variations.compareTitle')}
          className="w-full min-w-[32rem] border-collapse text-sm"
        >
          <thead>
            <tr className="align-bottom">
              <th className="sticky left-0 z-10 w-40 bg-panel p-1.5" />
              <th className="min-w-32 p-1.5 text-left font-normal">
                <div className="font-medium text-text">{fittedName}</div>
                <Pill tone="accent">{t('fittings.variations.fitted')}</Pill>
              </th>
              {rows.map((row) => (
                <th key={row.typeId} className="min-w-32 p-1.5 text-left font-normal">
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-medium text-text">{row.name}</span>
                    <IconButton
                      variant="plain"
                      size="sm"
                      icon={<Icon.Close />}
                      label={t('fittings.variations.removeColumn', { name: row.name })}
                      onClick={() => dispatch({ type: 'pick', typeId: row.typeId })}
                    />
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-dim">
                    <Pill>{row.metaGroupName}</Pill>
                    {row.price !== null && <IskAmount value={row.price} />}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-1"
                    onClick={() => onSwap(row.typeId)}
                  >
                    {t('fittings.variations.swapIn')}
                  </Button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sectionRow(t('fittings.variations.thisModule'))}
            {loading && (
              <tr>
                <td colSpan={rows.length + 2} className="p-1.5 text-text-dim">
                  {t('common.loading')}
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={rows.length + 2} className="p-1.5 text-danger">
                  {t('fittings.variations.attributesFailed')}
                </td>
              </tr>
            )}
            {data && attributeRows.length === 0 && (
              <tr>
                <td colSpan={rows.length + 2} className="p-1.5 text-text-dim">
                  {t('fittings.variations.noAttributeChanges')}
                </td>
              </tr>
            )}
            {attributeRows.map((row) => (
              <tr key={row.key} className="border-t border-line">
                <th scope="row" className={labelCell}>
                  {row.name}
                </th>
                {typeIds.map((typeId) => (
                  <td key={typeId} className={cx('p-1.5', typeId === fittedTypeId && 'text-text')}>
                    <AttributeCell row={row} typeId={typeId} fittedTypeId={fittedTypeId} />
                  </td>
                ))}
              </tr>
            ))}
            {statKeys.length > 0 && sectionRow(t('fittings.variations.yourFit'))}
            {statKeys.map((key) => (
              <tr key={key} className="border-t border-line">
                <th scope="row" className={labelCell}>
                  {t(`fittings.compare.stat.${key}`)}
                </th>
                <td className="p-1.5 text-text-dim">—</td>
                {rows.map((row) => {
                  const change = statChangeFor(row.delta, key);
                  return (
                    <td key={row.typeId} className="p-1.5">
                      {change ? (
                        <StatDelta change={change} />
                      ) : (
                        <span className="text-text-dim">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
