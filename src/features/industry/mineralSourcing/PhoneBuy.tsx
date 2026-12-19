import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import { ValueList, ValueRow } from '@/components/ui/ValueList';
import type { BuyLine } from '@/engine/industry/mineralSourcing';
import { ItemInfoLink } from '@/features/entities';
import { HubShortageMark, type HubShortage } from './HubShortageMark';
import { formatCount } from '@/lib/formatCount';
import { formatVolume } from '../format';

export function PhoneBuy({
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
      stickyStart: true,
      header: t(showGives ? 'industry.minerals.oreColumn' : 'industry.minerals.mineralColumn'),
      render: (r) => (
        <>
          <span className="flex items-center gap-1.5 font-semibold">
            <ItemInfoLink typeId={r.typeId} itemName={name(r.typeId)}>
              {name(r.typeId)}
            </ItemInfoLink>
            {shortage(r.typeId) && <HubShortageMark hub={hub} shortage={shortage(r.typeId)!} />}
          </span>
          <span className="block text-xs text-text-dim">
            {t('industry.minerals.unitsVolume', {
              units: formatCount(r.units),
              volume: formatVolume(r.volume),
            })}
          </span>
        </>
      ),
    },
    {
      id: 'cost',
      header: t('industry.minerals.costColumn'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (r) => (r.cost === null ? '—' : <IskAmount value={r.cost} decimals={0} />),
    },
  ];
  return (
    <DataTable
      responsive="table"
      stickyHeader={false}
      columns={columns}
      rows={rows}
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.buyTitle')}
      expandableRow={
        showGives
          ? {
              renderDetail: (r) => (
                <ValueList variant="plain" className="px-3 py-2">
                  {Object.entries(r.outputs ?? {}).map(([id, quantity]) => (
                    <ValueRow key={id} label={name(Number(id))} value={formatCount(quantity)} />
                  ))}
                </ValueList>
              ),
            }
          : undefined
      }
    />
  );
}
