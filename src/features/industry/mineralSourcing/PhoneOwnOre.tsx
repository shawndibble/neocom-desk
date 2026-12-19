import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '@/components/ui';
import { Checkbox } from '@/components/ui/Checkbox';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCount } from '@/lib/formatCount';
import type { OwnedOre } from './useMineralSourcing';

const shortPlace = (label: string) => label.split(' - ').slice(0, 2).join(' · ');

export function PhoneOwnOre({
  ores,
  name,
  onToggle,
}: {
  ores: readonly OwnedOre[];
  name: (typeId: number) => string;
  onToggle: (typeId: number) => void;
}) {
  const { t } = useTranslation();
  const placeHeader = (where: string) => {
    const short = shortPlace(where);
    return ores.some((o) => o.where !== where && shortPlace(o.where) === short) ? where : short;
  };
  const gives = (o: OwnedOre) =>
    o.unitsUsed > 0
      ? Object.entries(o.outputs)
          .map(([id, quantity]) => `${name(Number(id))} ${formatCompactNumber(quantity)}`)
          .join(' · ')
      : t('industry.minerals.inHangar', { owned: formatCount(o.owned) });
  const columns: DataTableColumn<OwnedOre>[] = [
    {
      id: 'ore',
      stickyStart: true,
      header: t('industry.minerals.oreColumn'),
      render: (o) => (
        <label className="flex min-h-11 items-center gap-3">
          <Checkbox checked={o.included} onChange={() => onToggle(o.typeId)} />
          <span className="min-w-0">
            <span className="block font-semibold">{name(o.typeId)}</span>
            {o.morePlaces > 0 && (
              <span className="block text-xs text-text-dim">
                {t('industry.minerals.morePlaces', { count: o.morePlaces })}
              </span>
            )}
            <span className="block text-xs text-text-dim">{gives(o)}</span>
          </span>
        </label>
      ),
    },
    {
      id: 'units',
      header: t('industry.minerals.useColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (o) =>
        o.unitsUsed === 0 ? (
          <span className="text-xs text-text-dim">
            {t(o.included ? 'industry.minerals.notNeeded' : 'industry.minerals.notUsed')}
          </span>
        ) : (
          <>
            {formatCount(o.unitsUsed)}
            <span className="block text-xs text-text-dim">
              {o.unitsUsed === o.owned
                ? t('industry.minerals.usedAll')
                : t('industry.minerals.usedOf', { owned: formatCount(o.owned) })}
            </span>
          </>
        ),
    },
  ];
  return (
    <DataTable
      responsive="table"
      stickyHeader={false}
      density="compact"
      columns={columns}
      rows={ores}
      rowKey={(o) => o.typeId}
      label={t('industry.minerals.ownTitle')}
      groupBy={{
        allWidths: true,
        minSize: 1,
        defaultExpanded: () => true,
        key: (o) => o.where,
        renderHeader: (rows) => (
          <span className="text-xs font-semibold text-text-dim uppercase">
            {placeHeader(rows[0]!.where)}
          </span>
        ),
      }}
    />
  );
}
