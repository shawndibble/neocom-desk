import { attributeCellDelta, type OwnAttributeRow } from '@/engine/fittings/variationTable';
import { formatAttributeValue } from '@/features/market/format';
import { cx } from '@/lib/cx';
import { ownCellText } from './ownAttributes';

export function OwnAttributeCell({
  row,
  typeId,
  fittedTypeId,
  wrap = false,
}: {
  row: OwnAttributeRow;
  typeId: number;
  fittedTypeId: number;
  wrap?: boolean;
}) {
  const delta = attributeCellDelta(row, typeId, fittedTypeId);
  const cell = row.cells.get(typeId);
  return (
    <span className={cx('tabular-nums', wrap ? 'break-words' : 'whitespace-nowrap')}>
      {ownCellText(cell)}
      {delta !== null && (
        <span className={cx('ml-1.5 text-xs text-text-dim', wrap && 'whitespace-nowrap')}>
          ({delta > 0 ? '+' : '−'}
          {formatAttributeValue(Math.abs(delta), cell?.unit)})
        </span>
      )}
    </span>
  );
}
