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
import { ProductionRunEditModal } from './ProductionRunEditModal';
import {
  useDeleteInventionRun,
  useInventionRunColumns,
  type InventionRunRow,
} from './useInventionRunColumns';
import { UnloggedDeliveriesButton } from './UnloggedDeliveriesBadge';
import { useProductionLedger } from './useProductionLedger';
import { useUnloggedInventionJobs } from './useJobHistory';

const NO_SALES = { saleLinks: [], orderWatches: [] };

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
  const remove = useDeleteInventionRun();
  const editing = rows.find((r) => r.run.id === editingRunId);

  const rollup = rollupInventionRuns(rows.map((r) => r.run));
  const expectedRate = model && model.attempts > 0 ? model.expectedCopies / model.attempts : null;
  const percent = (rate: number | null) => (rate === null ? '—' : formatPercent(rate * 100));
  const summary = t('industry.inventionRuns.summary', {
    attempts: rollup.attempts,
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
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:order-last max-md:basis-full empty:hidden">
            {rollup.count > 0 && (
              <span className="text-xs tabular-nums text-text-dim">{summary}</span>
            )}
            <UnloggedDeliveriesButton count={jobs.length} onClick={() => setLogging(true)} />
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

      <ProductionRunEditModal
        characterId={plan.characterId}
        row={editing && { run: editing.run, ...NO_SALES }}
        onClose={() => setEditingRunId(null)}
        onDelete={() => {
          if (editing) remove.confirmDelete(editing.run);
          setEditingRunId(null);
        }}
      />
      {remove.dialog}
    </>
  );
}
