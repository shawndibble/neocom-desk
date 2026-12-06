import { attributeCellDelta, type OwnAttributeRow } from '@/engine/fittings/variationTable';
import { formatAttributeValue } from '@/features/market/format';
import { ownCellText } from './ownAttributes';

export function OwnAttributeCell({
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
    <span className="whitespace-nowrap tabular-nums">
      {ownCellText(cell)}
      {delta !== null && (
        <span className="ml-1.5 text-xs text-text-dim">
          ({delta > 0 ? '+' : '−'}
          {formatAttributeValue(Math.abs(delta), cell?.unit)})
        </span>
      )}
    </span>
  );
}
