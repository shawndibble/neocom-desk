import type { TFunction } from 'i18next';
import { DataTableDenseCell, IskAmount, IskDelta, type DataTableColumn } from '@/components/ui';
import { COL_ISK, COL_QUANTITY } from '@/components/ui/dataTableWidths';
import { SecurityValue } from '@/features/assets/assetBrowserRows';
import { RefineFigureButton } from '@/features/market/RefineFigureButton';
import { formatCount } from '@/lib/formatCount';
import { oreBreakdownSummary, sumUnits } from './oreBreakdown';
import type { OverviewColumnId } from './overviewColumns';
import { higherValue, type HigherValue, type MiningYieldViewRow } from './overviewView';
import { UnpricedIsk } from './UnpricedIsk';
import { sumVolume } from './volume';
import { VolumeDisplay } from './volumeDisplay';

export function entryVolume(
  row: Pick<MiningYieldViewRow, 'entry'>,
  typeVolumes: ReadonlyMap<number, number>
) {
  return sumVolume(
    row.entry.oreLines,
    (line) => line.typeId,
    (line) => line.quantity,
    typeVolumes
  );
}

export interface OverviewColumnsInput {
  t: TFunction;
  valueOnWord: string;
  systemName: (row: MiningYieldViewRow) => string;
  systemSecurity: ReadonlyMap<number, number>;
  typeNames: ReadonlyMap<number, string>;
  typeVolumes: ReadonlyMap<number, number>;
  refining: boolean;
  onOpenRefine: ((row: MiningYieldViewRow) => void) | null;
}

export function overviewColumnsById({
  t,
  valueOnWord,
  systemName,
  systemSecurity,
  typeNames,
  typeVolumes,
  refining,
  onOpenRefine,
}: OverviewColumnsInput): Record<OverviewColumnId, DataTableColumn<MiningYieldViewRow>> {
  const marked = (row: MiningYieldViewRow, side: HigherValue, value: number) => {
    const figure = <UnpricedIsk valuation={row.valuation} value={value} />;
    if (higherValue(row, refining) !== side) return figure;
    return (
      <span className="font-semibold text-isk-pos">
        {figure}
        <span className="sr-only"> ({t('miningTax.overview.higherValue')})</span>
      </span>
    );
  };
  const refined = (row: MiningYieldViewRow) => marked(row, 'refined', row.valuation.refineValue);
  return {
    character: {
      id: 'character',
      width: '20ch',
      header: t('miningTax.characterColumn'),
      className: 'truncate',
      render: (row) => <span>{row.characterName}</span>,
      sortValue: (row) => row.characterName,
    },
    system: {
      id: 'system',
      width: '18ch',
      header: t('miningTax.systemColumn'),
      render: (row) => (
        <DataTableDenseCell>
          <span>{systemName(row)}</span>
          <SecurityValue security={systemSecurity.get(row.entry.solarSystemId)} />
        </DataTableDenseCell>
      ),
      sortValue: (row) => systemName(row),
    },
    oreBreakdown: {
      id: 'oreBreakdown',
      header: t('miningTax.overview.oreBreakdownColumn'),
      render: (row) => oreBreakdownSummary(row.entry.oreLines, typeNames),
      sortValue: (row) => oreBreakdownSummary(row.entry.oreLines, typeNames),
    },
    units: {
      id: 'units',
      width: COL_QUANTITY,
      header: t('miningTax.overview.unitsColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => formatCount(sumUnits(row.entry.oreLines)),
      sortValue: (row) => sumUnits(row.entry.oreLines),
      stackAffix: { after: ` ${t('miningTax.overview.unitsColumn').toLowerCase()}` },
    },
    volume: {
      id: 'volume',
      width: '16ch',
      header: t('miningTax.overview.volumeColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => (
        <VolumeDisplay volume={entryVolume(row, typeVolumes)} typeNames={typeNames} t={t} />
      ),
      sortValue: (row) => entryVolume(row, typeVolumes).m3,
      stackAffix: { after: ` ${t('miningTax.overview.volumeUnit')}` },
    },
    rawValue: {
      id: 'rawValue',
      width: COL_ISK,
      header: t('miningTax.overview.oreValue', { side: valueOnWord }),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => marked(row, 'ore', row.valuation.rawValue),
      sortValue: (row) => row.valuation.rawValue,
      stackAffix: { before: `${t('miningTax.overview.oreValueShort')} ` },
    },
    buyValue: {
      id: 'buyValue',
      width: COL_ISK,
      header: t('miningTax.overview.buyValue'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (row.buyValue > 0 ? <IskAmount value={row.buyValue} decimals={0} /> : '—'),
      sortValue: (row) => row.buyValue,
      stackAffix: { before: `${t('miningTax.overview.basis.buyOption')} ` },
    },
    sellValue: {
      id: 'sellValue',
      width: COL_ISK,
      header: t('miningTax.overview.sellValue'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (row.sellValue > 0 ? <IskAmount value={row.sellValue} decimals={0} /> : '—'),
      sortValue: (row) => row.sellValue,
      stackAffix: { before: `${t('miningTax.overview.basis.sellOption')} ` },
    },
    refineValue: {
      id: 'refineValue',
      width: COL_ISK,
      header: t('miningTax.overview.refineValue'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) =>
        onOpenRefine && row.valuation.refineValue > 0 ? (
          <RefineFigureButton
            name={`${row.entry.date} ${row.characterName}`}
            onOpen={() => onOpenRefine(row)}
          >
            {refined(row)}
          </RefineFigureButton>
        ) : (
          refined(row)
        ),
      sortValue: (row) => row.valuation.refineValue,
      stackAffix: { before: `${t('miningTax.overview.refineValueShort')} ` },
    },
    refineDelta: {
      id: 'refineDelta',
      width: COL_ISK,
      header: t('miningTax.overview.refineDelta'),
      headerTooltip: t('miningTax.overview.refineDeltaHint'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) =>
        row.refineDelta === null ? '—' : <IskDelta amount={row.refineDelta} decimals={0} />,
      sortValue: (row) => row.refineDelta ?? undefined,
      cardCorner: true,
    },
  };
}
