import { useTranslation } from 'react-i18next';
import { useIsPhone } from '@/lib/useIsPhone';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import { Checkbox } from '@/components/ui/Checkbox';
import { formatCount } from '@/lib/formatCount';
import { OreName } from './OreName';
import { OreOutputs } from './OreOutputs';
import type { OwnedOre } from './useMineralSourcing';

export function OwnOreTable({
  ores,
  name,
  onToggle,
}: {
  ores: readonly OwnedOre[];
  name: (typeId: number) => string;
  onToggle: (typeId: number) => void;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const columns: DataTableColumn<OwnedOre>[] = [
    {
      id: 'ore',
      header: t('industry.minerals.oreColumn'),
      render: (o) => (
        <label className="inline-flex min-h-6 items-center gap-2 pointer-coarse:min-h-11">
          <Checkbox checked={o.included} onChange={() => onToggle(o.typeId)} />
          <OreName typeId={o.typeId} name={name(o.typeId)} />
        </label>
      ),
    },
    {
      id: 'where',
      header: t('industry.minerals.whereColumn'),
      className: 'text-text-dim',
      render: (o) =>
        o.morePlaces > 0
          ? t('industry.minerals.wherePlus', { place: o.where, count: o.morePlaces })
          : o.where,
    },
    {
      id: 'units',
      header: t('industry.minerals.useColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (o) =>
        t('industry.minerals.useOfOwned', {
          used: formatCount(o.unitsUsed),
          owned: formatCount(o.owned),
        }),
    },
    {
      id: 'gives',
      header: t('industry.minerals.givesColumn'),
      render: (o) =>
        o.unitsUsed > 0 ? (
          <OreOutputs outputs={o.outputs} name={name} />
        ) : (
          <span className="text-text-dim">
            {t(o.included ? 'industry.minerals.notNeeded' : 'industry.minerals.notUsed')}
          </span>
        ),
    },
    {
      id: 'sells',
      header: t('industry.minerals.sellsForColumn'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (o) => (o.sellsFor === null ? '—' : <IskAmount value={o.sellsFor} decimals={0} />),
    },
  ];
  const [ore, where, units, gives, sells] = columns;
  const phoneColumns: DataTableColumn<OwnedOre>[] = [
    ore!,
    {
      id: 'details',
      header: '',
      render: (o) => (
        <span className="block w-full space-y-1">
          <span className="block">{where!.render(o)}</span>
          <span className="flex flex-wrap gap-x-3">
            <span>
              {units!.header} {units!.render(o)}
            </span>
            {o.sellsFor !== null && (
              <span>
                {sells!.header} {sells!.render(o)}
              </span>
            )}
          </span>
          {gives!.render(o)}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      columns={isPhone ? phoneColumns : columns}
      rows={ores}
      stackLayout="dense"
      rowKey={(o) => o.typeId}
      label={t('industry.minerals.ownTitle')}
    />
  );
}
