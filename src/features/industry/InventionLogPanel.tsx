import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { CollapsiblePanel, DataTable } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { TableScroll } from '@/components/ui/TableScroll';
import { db, type BuildPlanRecord, type ProductionRunRecord } from '@/db';
import { ItemInfoLink } from '@/features/entities';
import type { BlueprintCatalog } from './blueprintCatalog';
import { isInventionRun } from './inventionPlan';
import { rollupInventionRuns } from './inventionRunLog';
import { useInventionRunColumns, type InventionRunRow } from './useInventionRunColumns';
import { formatIsk } from '@/lib/isk';

interface LogRow extends InventionRunRow {
  name: string;
  planExists: boolean;
}

const NO_RUNS: ProductionRunRecord[] = [];

export function InventionLogPanel({
  characterId,
  catalog,
  plans,
  onOpenRun,
}: {
  characterId: number;
  catalog: BlueprintCatalog;
  plans: readonly BuildPlanRecord[];
  onOpenRun: (buildPlanId: string) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const runs =
    useLiveQuery(
      () =>
        db.productionRuns
          .where('characterId')
          .equals(characterId)
          .filter((run) => isInventionRun(run))
          .toArray(),
      [characterId]
    ) ?? NO_RUNS;
  const planNames = useMemo(() => new Map(plans.map((p) => [p.id, p.name])), [plans]);
  const rows = useMemo<LogRow[]>(
    () =>
      runs
        .map((run) => {
          const planName = planNames.get(run.buildPlanId);
          return {
            run,
            name: planName ?? catalog.typesById[run.productTypeID]?.name ?? `#${run.productTypeID}`,
            planExists: planName !== undefined,
          };
        })
        .sort((a, b) => b.run.loggedAt - a.run.loggedAt),
    [runs, planNames, catalog]
  );
  const [logged, ...rest] = useInventionRunColumns<LogRow>(runs);
  const columns: DataTableColumn<LogRow>[] = [
    logged,
    {
      id: 'blueprint',
      header: t('industry.inventionRuns.blueprint'),
      sortValue: (r) => r.name,
      render: (r) =>
        r.planExists ? (
          <span className={entityLinkClassName()}>{r.name}</span>
        ) : (
          <ItemInfoLink typeId={r.run.productTypeID}>{r.name}</ItemInfoLink>
        ),
    },
    ...rest,
  ];

  if (rows.length === 0) return null;
  const rollup = rollupInventionRuns(runs);

  return (
    <CollapsiblePanel
      title={t('industry.inventionRuns.title')}
      meta={
        <span className="text-xs tabular-nums text-text-dim">
          {t('industry.inventionRuns.logsSummary', {
            count: rollup.count,
            spent: formatIsk(rollup.spent),
          })}
        </span>
      }
      expanded={expanded}
      onToggle={() => setExpanded((open) => !open)}
      labels={{ show: t('industry.inventionRuns.show'), hide: t('industry.inventionRuns.hide') }}
      padded={false}
    >
      <TableScroll>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.run.id}
          label={t('industry.inventionRuns.title')}
          density="compact"
          mobileSort
          onRowClick={(r) => r.planExists && onOpenRun(r.run.buildPlanId)}
          rowClickable={(r) => r.planExists}
        />
      </TableScroll>
    </CollapsiblePanel>
  );
}
