import { buildCompareMatrix, type CompareCell } from '@/engine/market/attributeCompareMatrix';
import { changedAttributeRows, type OwnAttributeRow } from '@/engine/fittings/variationTable';
import { formatAttributeValue } from '@/features/market/format';
import type { CompareAttributesData } from '@/features/market/useCompareAttributes';

export function ownAttributeRows(
  data: CompareAttributesData | null,
  typeIds: readonly number[]
): OwnAttributeRow[] {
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
}

export function ownCellText(cell: CompareCell | undefined): string {
  if (!cell) return '—';
  if (cell.displayValue) return cell.displayValue;
  return `${formatAttributeValue(cell.value, cell.unit)}${cell.unit ? ` ${cell.unit}` : ''}`;
}
