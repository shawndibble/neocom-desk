import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '@/components/ui';
import type { MineralSource } from '@/engine/industry/mineralSourcing';
import { ItemInfoLink } from '@/features/entities';
import { formatCount } from '@/lib/formatCount';

const PARTS = [
  { key: 'own', color: 'bg-success', label: 'industry.minerals.fromOwn' },
  { key: 'bought', color: 'bg-accent', label: 'industry.minerals.fromOre' },
  { key: 'asMineral', color: 'bg-text-dim', label: 'industry.minerals.fromMineral' },
] as const;

export function CoverageTable({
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
      header: t('industry.minerals.mineralColumn'),
      render: (r) => (
        <span className="font-semibold">
          <ItemInfoLink typeId={r.typeId} itemName={name(r.typeId)}>
            {name(r.typeId)}
          </ItemInfoLink>
        </span>
      ),
    },
    {
      id: 'need',
      header: t('industry.minerals.needColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (r) => formatCount(r.need),
    },
    {
      id: 'source',
      header: t('industry.minerals.sourceColumn'),
      className: 'w-3/5',
      render: (r) => {
        const used = PARTS.filter((part) => r[part.key] > 0);
        return (
          <span className="block w-full min-w-64 space-y-0.5">
            <span className="flex h-3 overflow-hidden rounded-xs bg-line" aria-hidden="true">
              {used.map((part) => (
                <span
                  key={part.key}
                  className={part.color}
                  style={{ width: `${(r[part.key] / r.need) * 100}%` }}
                />
              ))}
            </span>
            <span className="block text-xs text-text-dim">
              {used
                .map((part) => t(part.label, { quantity: formatCount(r[part.key]) }))
                .join(' · ')}
            </span>
          </span>
        );
      },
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
      columns={columns}
      rows={coverage}
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.coverageTitle')}
    />
  );
}
