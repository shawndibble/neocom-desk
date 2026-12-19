import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, IskFigureGroup } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { formatCount } from '@/lib/formatCount';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import { buildMaterialsGraph, treeEntries } from './materialsGraph';
import { SwapButton } from './SwapButton';

interface ProductRow {
  key: string;
  planId: string;
  typeID: number;
  depth: number;
  built: boolean;
  bought: boolean;
  quantity: number;
  lineCost: number;
  unpriced: boolean;
}

function productRows(members: readonly BuildGroupMember[]): ProductRow[] {
  return members.flatMap((member) => {
    const entries = member.bought
      ? member.tableMaterials.map((line) => ({ key: 'bought', depth: 1, kind: 'bought', line }))
      : treeEntries(buildMaterialsGraph(member.result.materials));
    return entries.map(({ key, depth, kind, line }) => ({
      key: `${member.planId}/${key}`,
      planId: member.planId,
      typeID: line.typeID,
      depth,
      built: kind === 'built',
      bought: member.bought ?? false,
      quantity: line.quantity,
      lineCost: line.lineCost,
      unpriced: line.unpriced,
    }));
  });
}

interface GroupByProductProps {
  members: readonly BuildGroupMember[];
  catalog: BlueprintCatalog;
  canBuild: (typeID: number) => boolean;
  onBuildHere: (typeID: number, build: boolean) => void;
}

export function GroupByProduct({ members, catalog, canBuild, onBuildHere }: GroupByProductProps) {
  const { t } = useTranslation();
  const rows = useMemo(() => productRows(members), [members]);
  const columns = useMemo<DataTableColumn<ProductRow>[]>(
    () => [
      {
        id: 'material',
        header: t('industry.material'),
        primary: true,
        render: (row) => (
          <span
            className="flex flex-wrap items-center gap-x-2"
            style={{ paddingInlineStart: `${row.depth - 1}rem` }}
          >
            <span className="truncate">{nameForType(catalog, row.typeID)}</span>
            {!row.bought && (row.built || canBuild(row.typeID)) && (
              <SwapButton
                material={{ typeID: row.typeID, remainingQuantity: row.quantity }}
                name={nameForType(catalog, row.typeID)}
                kind={row.built ? 'buy' : 'build'}
                advice={undefined}
                onClick={() => onBuildHere(row.typeID, !row.built)}
              />
            )}
          </span>
        ),
      },
      {
        id: 'need',
        header: t('industry.errands.need'),
        stackAffix: { before: `${t('industry.errands.need')} ` },
        align: 'right',
        className: 'tabular-nums text-text-dim',
        render: (row) => formatCount(row.quantity),
      },
      {
        id: 'cost',
        header: t('industry.groupCostColumn'),
        cardCorner: true,
        align: 'right',
        className: 'tabular-nums',
        render: (row) => (
          <span>
            <IskAmount value={row.lineCost} decimals={0} />
            {row.unpriced && <span className="ml-1 text-warning">{t('industry.unpriced')}</span>}
          </span>
        ),
      },
    ],
    [t, catalog, canBuild, onBuildHere]
  );
  const byPlan = new Map(members.map((member) => [member.planId, member]));

  return (
    <IskFigureGroup>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.key}
        label={t('industry.groupViews.tree')}
        density="compact"
        responsive="stack"
        stackLayout="dense"
        groupBy={{
          allWidths: true,
          minSize: 1,
          key: (row) => row.planId,
          defaultExpanded: (group) => group[0]!.planId === members[0]?.planId,
          renderHeader: (group) => {
            const member = byPlan.get(group[0]!.planId)!;
            return (
              <span className="flex flex-1 justify-between gap-3">
                <span className="font-semibold">{member.planName}</span>
                <span className="tabular-nums">
                  {formatIskCompact(member.result.totalCost)}
                  <span className="sr-only">
                    {' '}
                    {t('common.iskExact', { amount: formatIsk(member.result.totalCost, 2) })}
                  </span>
                  {member.tableMaterials.some((line) => line.unpriced) && (
                    <span className="ml-1 text-warning">{t('industry.unpriced')}</span>
                  )}
                </span>
              </span>
            );
          },
        }}
      />
    </IskFigureGroup>
  );
}
