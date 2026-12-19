import type { CsvColumn, CsvTranslate } from '@/lib/csv';
import { exportFlag } from '@/lib/exportFlag';
import { rowVolume } from '@/engine/industry/materialVolume';
import type { MaterialCostLine } from '@/engine/industry/types';

export type GroupMaterialCsvRow = MaterialCostLine & {
  buyToShow: number;
  usedBy?: number;
  cost?: number | null;
};

export function groupMaterialsCsvColumns(
  t: CsvTranslate,
  nameFor: (typeID: number) => string,
  volumeFor: (typeID: number) => number | null,
  ownedFor: (typeID: number) => number | undefined
): CsvColumn<GroupMaterialCsvRow>[] {
  return [
    { header: t('industry.material'), value: (row) => nameFor(row.typeID) },
    { header: t('industry.groupUsedByColumn'), value: (row) => row.usedBy ?? null },
    { header: t('industry.errands.need'), value: (row) => row.quantity },
    { header: t('industry.volume'), value: (row) => rowVolume(row, volumeFor) },
    { header: t('industry.errands.haveColumn'), value: (row) => ownedFor(row.typeID) ?? null },
    { header: t('industry.errands.buyColumn'), value: (row) => row.buyToShow },
    { header: t('industry.groupCostColumn'), value: (row) => row.cost ?? null },
    {
      header: t('industry.csvUnpriced'),
      value: (row) => exportFlag(t, row.unpriced && row.buyToShow > 0),
    },
  ];
}
