import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { db, type ProductionRunRecord } from '@/db';
import { scheduleSync } from '@/sync';
import { Button, CollapsiblePanel, DataTable, EmptyState, Modal, Tooltip } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { SkillLevels } from '@/engine/industry/types';
import type { ResolvedStandings } from '@/engine/market/standings';
import {
  rollupProductionRuns,
  summarizeProductionRun,
  type ProductionRunSummary,
} from './productionRunSummary';
import {
  loggedAtColumn,
  quantityColumn,
  quantitySoldColumn,
  realizedProfitColumn,
  soldActionsColumn,
  statusColumn,
  totalCostColumn,
} from './productionRunColumns';
import type { ProductionRunInput } from './productionRunInput';
import { SaleLinkingModals } from './SaleLinkingControls';
import { RunLossModals } from './RunLossModals';
import { useRunLoss } from './useRunLoss';
import { useSaleLinking } from './useSaleLinking';
import { useProductionLedger } from './useProductionLedger';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { useColumnVisibility } from '@/lib/columnVisibility';
import { ProductionColumnPicker } from './ProductionColumnPicker';
import {
  PLAN_RUN_COLUMN_IDS,
  shownProductionColumns,
  useVisiblePlanRunColumns,
} from './productionColumnVisibility';
import { productionRunsCsvColumns } from './productionRunsCsv';
import { UnloggedDeliveriesBadge } from './UnloggedDeliveriesBadge';
import { ProductionRunEditModal, ProductionRunForm } from './ProductionRunEditModal';

interface ProductionRunsPanelProps {
  characterId: number;
  buildPlanId: string;
  defaults: {
    quantity: number;
    materialCost: number;
    jobFee: number;
    sourceJobId?: number;
  } | null;
  productTypeID: number | null;
  blueprintTypeId?: number;
  productName: string;
  skills: SkillLevels;
  standing?: ResolvedStandings;
  logRequest?: number;
}

export function ProductionRunsPanel({
  characterId,
  buildPlanId,
  defaults,
  productTypeID,
  blueprintTypeId,
  productName,
  skills,
  standing,
  logRequest = 0,
}: ProductionRunsPanelProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const planColumnsShown = useColumnVisibility(useVisiblePlanRunColumns, PLAN_RUN_COLUMN_IDS);
  const runsCsvColumns = useMemo(() => productionRunsCsvColumns(t), [t]);
  const [loggingOpen, setLoggingOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editingRunId, setEditingRunId] = useState<string | null>(null);
  const [dismissedLogRequest, setDismissedLogRequest] = useState(logRequest);
  const requestedOpen = logRequest > dismissedLogRequest && productTypeID !== null;
  const loggingModalOpen = loggingOpen || requestedOpen;

  const { runs, saleLinks, orderWatches, losses } = useProductionLedger(characterId, {
    byPlanId: buildPlanId,
  });

  const sale = useSaleLinking(characterId, saleLinks, orderWatches);
  const runLoss = useRunLoss(characterId, losses);

  const rows: ProductionRunSummary[] = useMemo(
    () =>
      runs.map((run) =>
        summarizeProductionRun(run, saleLinks, orderWatches, skills, standing, losses)
      ),
    [runs, saleLinks, orderWatches, skills, standing, losses]
  );

  const editingRow = editingRunId ? rows.find((r) => r.run.id === editingRunId) : undefined;

  function openLogProduction() {
    setLoggingOpen(true);
  }

  function closeLogProduction() {
    setLoggingOpen(false);
    setDismissedLogRequest(logRequest);
  }

  const rollup = rollupProductionRuns(rows);
  const runsSummary = t('industry.runsSummary', {
    count: rollup.count,
    profit: formatIsk(rollup.realizedProfit),
    open: rollup.openCount,
  });

  async function saveProductionRun({ quantity, materialCost, jobFee }: ProductionRunInput) {
    if (productTypeID === null) return;
    const now = Date.now();
    await db.productionRuns.add({
      id: crypto.randomUUID(),
      characterId,
      buildPlanId,
      productTypeID,
      quantity,
      materialCost,
      jobFee,
      totalCost: materialCost + jobFee,
      loggedAt: now,
      updatedAt: now,
      ...(defaults?.sourceJobId !== undefined && { sourceJobId: defaults.sourceJobId }),
    });
    scheduleSync(characterId, { collections: ['productionRuns'] });
    closeLogProduction();
  }

  function openEdit(run: ProductionRunRecord) {
    setEditingRunId(run.id);
  }

  const runsExport = useTableExport({
    surface: 'build-plan-runs',
    rows,
    columns: runsCsvColumns,
  });

  const allColumns: DataTableColumn<ProductionRunSummary>[] = [
    loggedAtColumn(t, timeZone),
    quantityColumn(t),
    totalCostColumn(t),
    {
      id: 'realizedRevenue',
      header: t('industry.realizedRevenue'),
      stackAffix: { after: ` ${t('industry.productionRunAffixRevenue')}` },
      align: 'right',
      className: 'tabular-nums',
      sortValue: (r) => r.profit.grossRevenue,
      render: (r) => formatIsk(r.profit.grossRevenue),
    },
    realizedProfitColumn(t, skills, () => standing),
    quantitySoldColumn(t),
    statusColumn(t),
    soldActionsColumn(sale, runLoss),
  ];
  const columns = shownProductionColumns(
    allColumns,
    PLAN_RUN_COLUMN_IDS,
    planColumnsShown.isVisible
  );

  return (
    <>
      <CollapsiblePanel
        title={t('industry.productionRuns')}
        wrapMeta
        metaOwnRow
        meta={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:order-last max-md:basis-full empty:hidden">
            {rollup.count > 0 && (
              <span className="text-xs tabular-nums text-text-dim">{runsSummary}</span>
            )}
            {blueprintTypeId !== undefined && (
              <UnloggedDeliveriesBadge
                characterId={characterId}
                blueprintTypeId={blueprintTypeId}
              />
            )}
          </span>
        }
        expanded={expanded}
        collapsible={runs.length > 0}
        onToggle={() => setExpanded((open) => !open)}
        labels={{ show: t('industry.runsShow'), hide: t('industry.runsHide') }}
        actions={
          <span className="flex items-center gap-2">
            {runs.length > 0 && (
              <>
                <TableActionsMenu name={t('industry.productionRuns')} tableExport={runsExport} />
                <ProductionColumnPicker
                  store={useVisiblePlanRunColumns}
                  ids={PLAN_RUN_COLUMN_IDS}
                  columns={allColumns}
                  rows={rows}
                  size="sm"
                />
              </>
            )}
            <Tooltip
              content={productTypeID === null ? t('industry.logProductionNeedsProduct') : null}
            >
              <Button
                size="sm"
                onClick={openLogProduction}
                aria-disabled={productTypeID === null || undefined}
              >
                <Icon.AddToPlan /> {t('industry.logProduction')}
              </Button>
            </Tooltip>
          </span>
        }
      >
        {runs.length === 0 ? (
          <EmptyState
            title={t('industry.productionRunsEmptyTitle')}
            hint={t('industry.productionRunsEmptyHint')}
            className="py-4"
          />
        ) : (
          <DataTable
            {...runsExport.tableProps}
            columns={columns}
            hideEmptyColumns
            rows={rows}
            rowKey={(r) => r.run.id}
            label={t('industry.productionRuns')}
            density="compact"
            stackLayout="dense"
            onRowClick={(r) => openEdit(r.run)}
          />
        )}
      </CollapsiblePanel>

      <Modal
        open={loggingModalOpen}
        onClose={closeLogProduction}
        title={t('industry.logProduction')}
      >
        {loggingModalOpen && (
          <ProductionRunForm
            key={logRequest}
            hint={t('industry.logProductionHint', { name: productName })}
            initial={defaults}
            onSubmit={(input) => void saveProductionRun(input)}
            submitLabel={t('industry.saveProductionRun')}
          />
        )}
      </Modal>

      <ProductionRunEditModal
        characterId={characterId}
        row={editingRow}
        onClose={() => setEditingRunId(null)}
        onDelete={sale.confirmDeleteRun}
      />

      <SaleLinkingModals sale={sale} />
      <RunLossModals loss={runLoss} />
    </>
  );
}
