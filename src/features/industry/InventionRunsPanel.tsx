import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, CollapsiblePanel, DataTable, EmptyState } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatIsk } from '@/lib/isk';
import { formatPercent } from './format';
import type { InventionPlanRecord } from './inventionPlan';
import type { InventionPlanModel } from './inventionPlanModel';
import { rollupInventionRuns } from './inventionRunLog';
import { LogInventionDialog } from './LogInventionDialog';
import { InventionRunEditModal } from './InventionRunEditModal';
import { useInventionRunColumns, type InventionRunRow } from './useInventionRunColumns';
import { UnloggedDeliveriesButton } from './UnloggedDeliveriesBadge';
import { useProductionLedger } from './useProductionLedger';
import { useUnloggedInventionJobs } from './useJobHistory';

export function InventionRunsPanel({
  plan,
  model,
}: {
  plan: InventionPlanRecord;
  model: InventionPlanModel | null;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [logging, setLogging] = useState(false);
  const [editingRunId, setEditingRunId] = useState<string | null>(null);
  const { runs } = useProductionLedger(plan.characterId, { byPlanId: plan.id });
  const jobs = useUnloggedInventionJobs(plan.blueprintTypeID);
  const rows = useMemo(() => runs.filter((run) => run.invention).map((run) => ({ run })), [runs]);
  const columns = useInventionRunColumns<InventionRunRow>(runs);
  const editing = rows.find((r) => r.run.id === editingRunId);

  const rollup = rollupInventionRuns(rows.map((r) => r.run));
  const expectedRate = model && model.attempts > 0 ? model.expectedCopies / model.attempts : null;
  const percent = (rate: number | null) => (rate === null ? '—' : formatPercent(rate * 100));
  const summary = t('industry.inventionRuns.summary', {
    count: rollup.attempts,
    succeeded: rollup.succeeded,
    rate: percent(rollup.rate),
    expected: percent(expectedRate),
    perCopy: rollup.perCopy === null ? '—' : formatIsk(rollup.perCopy),
  });

  return (
    <>
      <CollapsiblePanel
        title={t('industry.inventionRuns.title')}
        wrapMeta
        metaOwnRow
        meta={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:order-last max-md:basis-full empty:hidden md:min-w-0 md:flex-1 md:basis-0 md:flex-nowrap">
            {rollup.count > 0 && (
              <span className="text-xs tabular-nums text-text-dim md:min-w-0 md:truncate">
                {summary}
              </span>
            )}
            <span className="shrink-0 empty:hidden">
              <UnloggedDeliveriesButton count={jobs.length} onClick={() => setLogging(true)} />
            </span>
          </span>
        }
        expanded={expanded}
        collapsible={rows.length > 0}
        onToggle={() => setExpanded((open) => !open)}
        labels={{
          show: t('industry.inventionRuns.show'),
          hide: t('industry.inventionRuns.hide'),
        }}
        actions={
          <Button size="sm" onClick={() => setLogging(true)}>
            <Icon.AddToPlan /> {t('industry.inventionRuns.log')}
          </Button>
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            title={t('industry.inventionRuns.emptyTitle')}
            hint={t('industry.inventionRuns.emptyHint')}
            className="py-4"
          />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.run.id}
            label={t('industry.inventionRuns.title')}
            density="compact"
            stackLayout="dense"
            onRowClick={(r) => setEditingRunId(r.run.id)}
          />
        )}
      </CollapsiblePanel>

      <LogInventionDialog
        open={logging}
        onClose={() => setLogging(false)}
        plan={plan}
        model={model}
        jobs={jobs}
      />

      <InventionRunEditModal run={editing?.run} onClose={() => setEditingRunId(null)} />
    </>
  );
}
