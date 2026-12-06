import { useTranslation } from 'react-i18next';
import { DataTable, IskFigureGroup, Panel, type DataTableColumn } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { TableScroll } from '@/components/ui/TableScroll';
import type { DetectedOwnedStockMap } from '@/engine/industry/ownedStock';
import { ownedStockOffer, type OwnedStockChange } from '@/engine/industry/ownedStockOffer';
import { hasShoppingList } from '@/engine/industry/shoppingList';
import type { MaterialSourcing, MaterialSourcingMap } from '@/engine/industry/types';
import { formatCount } from '@/lib/formatCount';
import type { BuildPlanRecord } from '@/db';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type {
  InventionInputLine,
  InventionJobLine,
  InventionPlanModel,
} from './inventionPlanModel';
import { IskOrDash } from './IskOrDash';
import { NotApplicable } from './NotApplicable';
import { OwnedStockHint } from './OwnedStockHint';
import type { OwnedStockDetection } from './ownedStockDetection';
import { PlanMaterialsActions } from './PlanMaterialsActions';
import { PlanOwnedStockControl } from './PlanOwnedStockControl';
import type { PlanPatch } from './planPatch';
import { HaveCell, PriceCell, PriceResetButton } from './EditableCell';
import { useEditedCell } from './useEditedCell';
import { useOwnedStockBulk } from './useOwnedStockBulk';
import type { useShoppingListCopy } from './useShoppingListCopy';

type InputRow =
  | { kind: 'item'; key: string; line: InventionInputLine }
  | { kind: 'job'; key: string; job: InventionJobLine };

interface InventionInputsPanelProps {
  model: InventionPlanModel;
  catalog: BlueprintCatalog;
  plan: Pick<BuildPlanRecord, 'ownedStockScope' | 'includeCorpAssets'>;
  sourcing: MaterialSourcingMap | undefined;
  shopping: ReturnType<typeof useShoppingListCopy>;
  detectedStock: DetectedOwnedStockMap;
  detection: OwnedStockDetection;
  corpAvailable: boolean;
  update: (patch: PlanPatch) => void;
  onSourcingChange: (typeID: number, patch: MaterialSourcing) => void;
  onOwnedStockChange: (changes: readonly OwnedStockChange[]) => void;
}

export function InventionInputsPanel({
  model,
  catalog,
  plan,
  sourcing,
  shopping,
  detectedStock,
  detection,
  corpAvailable,
  update,
  onSourcingChange,
  onOwnedStockChange,
}: InventionInputsPanelProps) {
  const { t } = useTranslation();
  const have = useEditedCell();
  const price = useEditedCell();
  const ownedFor = (typeID: number) => sourcing?.[typeID]?.ownedQuantity;
  const ownedBulk = useOwnedStockBulk({
    write: onOwnedStockChange,
    ownedFor,
    scopedQuantityFor: detection.scopedQuantityFor,
  });
  const nameFor = (typeID: number) => nameForType(catalog, typeID);
  const rows: InputRow[] = [
    ...model.inputs.map((line): InputRow => ({ kind: 'item', key: `i${line.typeID}`, line })),
    ...model.jobs.map((job): InputRow => ({ kind: 'job', key: `j${job.kind}`, job })),
  ];

  const columns: DataTableColumn<InputRow>[] = [
    {
      id: 'input',
      header: t('industry.inventionPage.inputColumn'),
      primary: true,
      headerCellClassName: 'max-xl:w-40',
      render: (row) =>
        row.kind === 'item'
          ? nameFor(row.line.typeID)
          : row.job.kind === 'copy'
            ? t('industry.inventionPage.copyJob', { count: row.job.count })
            : t('industry.inventionPage.inventionJobs'),
    },
    {
      id: 'need',
      header: t('industry.errands.need'),
      stackAffix: { before: `${t('industry.errands.need')} ` },
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) => formatCount(row.kind === 'item' ? row.line.quantity : row.job.count),
    },
    {
      id: 'have',
      header: t('industry.errands.haveColumn'),
      stackEdge: 'end',
      align: 'right',
      headerCellClassName: 'w-32',
      render: (row) => {
        if (row.kind === 'job') return <span data-dense-omit />;
        const { line } = row;
        const name = nameFor(line.typeID);
        const owned = ownedFor(line.typeID);
        const scopedQuantity = detection.scopedQuantityFor(line.typeID);
        const offer = ownedStockOffer(line, scopedQuantity, owned);
        return (
          <HaveCell
            id={line.typeID}
            name={name}
            owned={owned}
            cell={have}
            hint={
              offer !== null && (
                <OwnedStockHint
                  scopedQuantity={scopedQuantity}
                  detection={detection}
                  materialName={name}
                  suggestion={offer}
                  reduction={detection.reducedFor?.(line.typeID) ?? null}
                  onApply={() => onSourcingChange(line.typeID, { ownedQuantity: offer })}
                />
              )
            }
            onCommit={(ownedQuantity) => onSourcingChange(line.typeID, { ownedQuantity })}
          />
        );
      },
    },
    {
      id: 'toBuy',
      header: t('industry.errands.buyColumn'),
      stackAffix: { before: `${t('industry.errands.buyColumn')} ` },
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) =>
        row.kind === 'job' ? (
          <span data-dense-omit />
        ) : row.line.remainingQuantity === 0 ? (
          <NotApplicable />
        ) : (
          formatCount(row.line.remainingQuantity)
        ),
    },
    {
      id: 'price',
      header: t('industry.price'),
      stackEdge: 'end',
      align: 'right',
      headerCellClassName: 'w-28',
      render: (row) => {
        if (row.kind === 'job') {
          const fee = (
            <span className="text-text-dim">
              <IskOrDash value={row.job.feeEach} decimals={0} />
            </span>
          );
          return row.job.kind === 'copy' ? (
            <HintText content={t('industry.inventionPage.estimateHint')}>{fee}</HintText>
          ) : (
            fee
          );
        }
        const { line } = row;
        const name = nameFor(line.typeID);
        const override = sourcing?.[line.typeID]?.overridePrice;
        const unitPrice = override ?? line.marketPrice;
        return (
          <span className="flex flex-col items-start gap-0.5 sm:items-end">
            <PriceCell
              id={line.typeID}
              name={name}
              cell={price}
              shown={unitPrice}
              editValue={unitPrice}
              overridden={override !== undefined}
              className={override !== undefined ? 'text-accent' : 'text-text'}
              onCommit={(overridePrice) => onSourcingChange(line.typeID, { overridePrice })}
            />
            {override !== undefined && (
              <span className="inline-flex items-center gap-1">
                <span className="text-[0.6875rem] text-accent">
                  {t('industry.priceSourceOverride')}
                </span>
                <PriceResetButton
                  name={name}
                  onReset={() => onSourcingChange(line.typeID, { overridePrice: undefined })}
                />
              </span>
            )}
          </span>
        );
      },
    },
    {
      id: 'cost',
      header: t('industry.errands.total'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-24',
      render: (row) =>
        row.kind === 'job' ? (
          <IskOrDash value={row.job.fee} decimals={0} />
        ) : (
          <IskOrDash value={row.line.unpriced ? null : row.line.lineCost} decimals={0} />
        ),
    },
  ];

  return (
    <Panel
      title={t('industry.inventionPage.inputsTitle', { count: model.attempts })}
      actions={
        <PlanMaterialsActions
          fetchedAt={null}
          copyState={shopping.copyState}
          copyDisabled={!hasShoppingList(model.inputs)}
          onCopy={() => void shopping.copyShoppingList()}
          showExport={false}
        />
      }
    >
      <div className="mb-3">
        <PlanOwnedStockControl
          scope={plan.ownedStockScope}
          includeCorpAssets={plan.includeCorpAssets ?? false}
          corpAvailable={corpAvailable}
          detectedStock={detectedStock}
          detection={detection}
          onScopeChange={(ownedStockScope) => update({ ownedStockScope })}
          onIncludeCorpAssetsChange={(include) => update({ includeCorpAssets: include })}
          onFillAll={() => ownedBulk.fillAll(model.inputs)}
          onClearAll={() => ownedBulk.clearAll(model.inputs)}
        />
      </div>
      <IskFigureGroup>
        <TableScroll>
          <DataTable
            label={t('industry.inventionPage.inputsLabel')}
            columns={columns}
            rows={rows}
            rowKey={(row) => row.key}
            className="table-fixed"
            density="compact"
            stackLayout="dense"
            groupBy={{
              key: (row) => row.kind,
              renderHeader: (group) =>
                group[0]?.kind === 'job'
                  ? t('industry.inventionPage.jobFeesGroup')
                  : t('industry.inventionPage.materialsGroup'),
              defaultExpanded: () => true,
              allWidths: true,
            }}
          />
        </TableScroll>
      </IskFigureGroup>
      {ownedBulk.toast}
    </Panel>
  );
}
