import type { TFunction } from 'i18next';
import type { DataTableColumn } from '@/components/ui';
import { iskPerM3, type AppraisalRow } from '@/engine/market/appraisal';
import { formatSellsPerDay } from '@/features/loyalty/offerRowDisplay';
import { formatIskAuto } from '@/lib/isk';
import { formatCubicMetres } from '@/lib/volume';
import { soldPerDay, type HaulingDemand } from './haulingDemand';

const LEAST_SHOWN_RATE = 0.05;

function soldPerDayText(rate: number | null): string {
  if (rate === null) return '—';
  if (rate === 0) return '0';
  return rate < LEAST_SHOWN_RATE ? '<0.1' : formatSellsPerDay(rate);
}

export function soldPerDayColumn<R extends { typeId: number }>(
  t: TFunction,
  demand: HaulingDemand | null,
  regionName: string,
  header: string = t('market.appraisal.columnSoldPerDay')
): DataTableColumn<R> {
  return {
    id: 'soldPerDay',
    header,
    headerTooltip: t('market.appraisal.columnSoldPerDayHelp', { region: regionName }),
    align: 'right',
    className: 'whitespace-nowrap tabular-nums text-text-dim',
    render: (row) => soldPerDayText(soldPerDay(demand, row.typeId)),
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
