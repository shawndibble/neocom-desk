import type { TFunction } from 'i18next';
import type { DataTableColumn } from '@/components/ui';
import { iskPerM3, type AppraisalRow } from '@/engine/market/appraisal';
import { HAULING_THRESHOLDS } from '@/engine/market/haulingMarket';
import { formatSellsPerDay } from '@/features/loyalty/offerRowDisplay';
import { formatIskAuto } from '@/lib/isk';
import { formatCubicMetres } from '@/lib/volume';
import type { HaulingDemand } from './haulingDemand';

export function soldPerDay(demand: HaulingDemand | null, typeId: number): number | null {
  if (demand === null) return null;
  return (demand.types.get(typeId)?.volume ?? 0) / HAULING_THRESHOLDS.historyDays;
}

export function appraisalSoldPerDayColumn(
  t: TFunction,
  demand: HaulingDemand | null,
  regionName: string
): DataTableColumn<AppraisalRow> {
  return {
    id: 'soldPerDay',
    header: t('market.appraisal.columnSoldPerDay'),
    headerTooltip: t('market.appraisal.columnSoldPerDayHelp', { region: regionName }),
    align: 'right',
    className: 'whitespace-nowrap tabular-nums text-text-dim',
    render: (row) => {
      const rate = soldPerDay(demand, row.typeId);
      if (rate === null) return '—';
      return rate === 0 ? '0' : formatSellsPerDay(rate);
    },
    sortValue: (row) => soldPerDay(demand, row.typeId) ?? undefined,
  };
}

export function appraisalVolumeColumn(t: TFunction): DataTableColumn<AppraisalRow> {
  return {
    id: 'volume',
    header: t('market.appraisal.columnVolume'),
    align: 'right',
    className: 'whitespace-nowrap tabular-nums text-text-dim',
    render: (row) => (row.volume === null ? '—' : formatCubicMetres(row.volume)),
    sortValue: (row) => row.volume ?? undefined,
    stackAffix: { after: ` ${t('market.appraisal.volumeUnit')}` },
  };
}

export function appraisalIskPerM3Column(t: TFunction): DataTableColumn<AppraisalRow> {
  return {
    id: 'iskPerM3',
    header: t('market.appraisal.columnIskPerM3'),
    align: 'right',
    className: 'whitespace-nowrap tabular-nums text-text-dim',
    render: (row) => {
      const rate = iskPerM3(row);
      return rate === null ? '—' : formatIskAuto(rate);
    },
    sortValue: (row) => iskPerM3(row) ?? undefined,
  };
}
