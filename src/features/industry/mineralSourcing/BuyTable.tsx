import { useTranslation } from 'react-i18next';
import { useIsPhone } from '@/lib/useIsPhone';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import type { OrePurchase } from '@/engine/industry/oreBuyPlan';
import { formatCount } from '@/lib/formatCount';
import { formatVolume } from '../format';
import { OreName } from './OreName';
import { OreOutputs } from './OreOutputs';

export interface BuyRow {
  typeId: number;
  units: number;
  volume: number;
  cost: number | null;
  outputs?: OrePurchase['outputs'];
}

export function BuyTable({
  rows,
  name,
  showGives,
}: {
  rows: readonly BuyRow[];
  name: (typeId: number) => string;
  showGives: boolean;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const columns: DataTableColumn<BuyRow>[] = [
    {
      id: 'item',
      header: t(showGives ? 'industry.minerals.oreColumn' : 'industry.minerals.mineralColumn'),
      render: (r) => <OreName typeId={r.typeId} name={name(r.typeId)} />,
      sortValue: (r) => name(r.typeId),
    },
    {
      id: 'units',
      header: t('industry.minerals.unitsColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (r) => formatCount(r.units),
      sortValue: (r) => r.units,
    },
    {
      id: 'volume',
      header: t('industry.minerals.volumeColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (r) => formatVolume(r.volume),
      sortValue: (r) => r.volume,
    },
    {
      id: 'cost',
      header: t('industry.minerals.costColumn'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (r) => (r.cost === null ? '—' : <IskAmount value={r.cost} decimals={0} />),
      sortValue: (r) => r.cost ?? undefined,
    },
    ...(showGives
      ? [
          {
            id: 'gives',
            header: t('industry.minerals.givesColumn'),
            render: (r: BuyRow) => <OreOutputs outputs={r.outputs ?? {}} name={name} />,
          },
        ]
      : []),
  ];
  const [item, units, volume, cost, gives] = columns;
  const phoneColumns: DataTableColumn<BuyRow>[] = [
    item!,
    {
      id: 'details',
      header: '',
      render: (r) => (
        <span className="block w-full space-y-1">
          <span className="flex flex-wrap gap-x-3 tabular-nums">
            <span>
              {units!.header} {units!.render(r)}
            </span>
            <span>{volume!.render(r)}</span>
            <span className="text-text">{cost!.render(r)}</span>
          </span>
          {gives?.render(r)}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      columns={isPhone ? phoneColumns : columns}
      rows={rows}
      stackLayout="dense"
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.buyTitle')}
    />
  );
}
