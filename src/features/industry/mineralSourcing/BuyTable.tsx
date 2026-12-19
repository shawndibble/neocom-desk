import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import type { BuyLine } from '@/engine/industry/mineralSourcing';
import { formatCount } from '@/lib/formatCount';
import { formatVolume } from '../format';
import { HubShortageMark, type HubShortage } from './HubShortageMark';
import { OreName } from './OreName';
import { OreOutputs } from './OreOutputs';

export function BuyTable({
  rows,
  name,
  showGives,
  hub,
  shortage,
}: {
  rows: readonly BuyLine[];
  name: (typeId: number) => string;
  showGives: boolean;
  hub: string;
  shortage: (typeId: number) => HubShortage | null;
}) {
  const { t } = useTranslation();
  const columns: DataTableColumn<BuyLine>[] = [
    {
      id: 'item',
      header: t(showGives ? 'industry.minerals.oreColumn' : 'industry.minerals.mineralColumn'),
      render: (r) => {
        const short = shortage(r.typeId);
        return (
          <span className="inline-flex items-center gap-1.5">
            <OreName typeId={r.typeId} name={name(r.typeId)} />
            {short && <HubShortageMark hub={hub} shortage={short} />}
          </span>
        );
      },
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
            render: (r: BuyLine) => <OreOutputs outputs={r.outputs ?? {}} name={name} />,
          },
        ]
      : []),
  ];
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.buyTitle')}
    />
  );
}
