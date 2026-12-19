import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '@/components/ui';
import type { MineralSource } from '@/engine/industry/mineralSourcing';
import { ItemInfoLink } from '@/features/entities';
import { formatCount } from '@/lib/formatCount';

const SOURCES = [
  { key: 'own', group: 'industry.minerals.groupOwn', part: 'industry.minerals.fromOwn' },
  { key: 'bought', group: 'industry.minerals.groupOre', part: 'industry.minerals.fromOre' },
  {
    key: 'asMineral',
    group: 'industry.minerals.groupMinerals',
    part: 'industry.minerals.fromMineral',
  },
] as const;

const sourcesOf = (row: MineralSource) => SOURCES.filter((source) => row[source.key] > 0);

export function PhoneCoverage({
  coverage,
  name,
}: {
  coverage: readonly MineralSource[];
  name: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const columns: DataTableColumn<MineralSource>[] = [
    {
      id: 'mineral',
      stickyStart: true,
      header: t('industry.minerals.mineralColumn'),
      render: (r) => {
        const used = sourcesOf(r);
        return (
          <>
            <ItemInfoLink typeId={r.typeId} itemName={name(r.typeId)}>
              {name(r.typeId)}
            </ItemInfoLink>
            {used.length > 1 && (
              <span className="block text-xs text-text-dim">
                {used.map((s) => t(s.part, { quantity: formatCount(r[s.key]) })).join(' · ')}
              </span>
            )}
          </>
        );
      },
    },
    {
      id: 'need',
      header: t('industry.minerals.needColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (r) => formatCount(r.need),
    },
    {
      id: 'spare',
      header: t('industry.minerals.spareColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums text-text-dim',
      render: (r) => (r.spare > 0 ? `+${formatCount(r.spare)}` : ''),
    },
  ];
  return (
    <DataTable
      responsive="table"
      stickyHeader={false}
      density="compact"
      columns={columns}
      rows={coverage}
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.coverageTitle')}
      groupBy={{
        allWidths: true,
        minSize: 1,
        defaultExpanded: () => true,
        key: (r) => {
          const used = sourcesOf(r);
          return used.length === 1 ? used[0]!.group : 'industry.minerals.groupMixed';
        },
        renderHeader: (rows) => {
          const used = sourcesOf(rows[0]!);
          return (
            <span className="text-xs font-semibold uppercase">
              {t(used.length === 1 ? used[0]!.group : 'industry.minerals.groupMixed')}
            </span>
          );
        },
      }}
    />
  );
}
