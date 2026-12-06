import { useTranslation } from 'react-i18next';
import {
  DataTable,
  IconButton,
  IskAmount,
  IskFigureGroup,
  Panel,
  type DataTableColumn,
} from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { TableScroll } from '@/components/ui/TableScroll';
import * as Icon from '@/components/ui/icons';
import type { DetectedOwnedStockMap } from '@/engine/industry/ownedStock';
import { ownedStockOffer, type OwnedStockChange } from '@/engine/industry/ownedStockOffer';
import { hasShoppingList } from '@/engine/industry/shoppingList';
import type { MaterialSourcing, MaterialSourcingMap } from '@/engine/industry/types';
import { formatCount } from '@/lib/formatCount';
import { maskIsk, roundIsk } from '@/lib/isk';
import { unmaskCount, unmaskNumber } from '@/lib/numberMask';
import type { BuildPlanRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type {
  InventionInputLine,
  InventionJobLine,
  InventionPlanModel,
} from './inventionPlanModel';
import { NotApplicable } from './NotApplicable';
import { OwnedStockHint } from './OwnedStockHint';
import type { OwnedStockDetection } from './ownedStockDetection';
import { PlanMaterialsActions } from './PlanMaterialsActions';
import { PlanOwnedStockControl } from './PlanOwnedStockControl';
import type { PlanPatch } from './planPatch';
import { SourcingInput } from './SourcingInput';
import { useOwnedStockBulk } from './useOwnedStockBulk';
import type { useShoppingListCopy } from './useShoppingListCopy';

type InputRow =
  | { kind: 'item'; key: string; line: InventionInputLine }
  | { kind: 'job'; key: string; job: InventionJobLine };

interface InventionInputsPanelProps {
  model: InventionPlanModel;
  catalog: BlueprintCatalog;
  hub: TradeHub;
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
  hub,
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
  const ownedFor = (typeID: number) => sourcing?.[typeID]?.ownedQuantity;
  const ownedBulk = useOwnedStockBulk({
    write: onOwnedStockChange,
    ownedFor,
    scopedQuantityFor: detection.scopedQuantityFor,
  });
  const nameFor = (typeID: number) => nameForType(catalog, typeID);
  const t1Name = nameFor(model.t1BlueprintTypeID);
  const rows: InputRow[] = [
    ...model.inputs.map((line): InputRow => ({ kind: 'item', key: `i${line.typeID}`, line })),
    ...model.jobs.map((job): InputRow => ({ kind: 'job', key: `j${job.kind}`, job })),
  ];
  const isk = (value: number | null) =>
    value === null ? t('common.unknown') : <IskAmount value={value} decimals={0} />;

  const columns: DataTableColumn<InputRow>[] = [
    {
      id: 'input',
      header: t('industry.inventionPage.inputColumn'),
      primary: true,
      render: (row) =>
        row.kind === 'item'
          ? nameFor(row.line.typeID)
          : row.job.kind === 'copy'
            ? t('industry.inventionPage.copyJob', { blueprint: t1Name, count: row.job.count })
            : t('industry.inventionPage.inventionJobs'),
    },
    {
      id: 'need',
      header: t('industry.errands.need'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) => formatCount(row.kind === 'item' ? row.line.quantity : row.job.count),
    },
    {
      id: 'have',
      header: t('industry.errands.haveColumn'),
      align: 'right',
      headerCellClassName: 'w-32',
      render: (row) => {
        if (row.kind === 'job') return null;
        const { line } = row;
        const name = nameFor(line.typeID);
        const owned = ownedFor(line.typeID);
        const scopedQuantity = detection.scopedQuantityFor(line.typeID);
        const offer = ownedStockOffer(line, scopedQuantity, owned);
        return (
          <span className="inline-flex flex-col items-start gap-0.5 sm:items-end">
            <SourcingInput
              value={owned}
              label={t('industry.errands.haveFor', { material: name })}
              inputMode="numeric"
              widthClassName="w-20"
              placeholder="0"
              mine={owned !== undefined && owned > 0}
              parse={unmaskCount}
              onCommit={(ownedQuantity) => onSourcingChange(line.typeID, { ownedQuantity })}
            />
            {offer !== null && (
              <OwnedStockHint
                scopedQuantity={scopedQuantity}
                detection={detection}
                materialName={name}
                suggestion={offer}
                reduction={detection.reducedFor?.(line.typeID) ?? null}
                onApply={() => onSourcingChange(line.typeID, { ownedQuantity: offer })}
              />
            )}
          </span>
        );
      },
    },
    {
      id: 'toBuy',
      header: t('industry.errands.buyColumn'),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: 'w-20',
      render: (row) =>
        row.kind === 'job' ? null : row.line.remainingQuantity === 0 ? (
          <NotApplicable />
        ) : (
          formatCount(row.line.remainingQuantity)
        ),
    },
    {
      id: 'price',
      header: t('industry.price'),
      align: 'right',
      headerCellClassName: 'w-36',
      headerTooltip: t('industry.inventionPage.priceHint', { hub: hub.systemName }),
      render: (row) => {
        if (row.kind === 'job') {
          const fee = <span className="text-text-dim">{isk(row.job.feeEach)}</span>;
          return row.job.kind === 'copy' ? (
            <HintText content={t('industry.inventionPage.estimateHint')}>{fee}</HintText>
          ) : (
            fee
          );
        }
        const { line } = row;
        const name = nameFor(line.typeID);
        const override = sourcing?.[line.typeID]?.overridePrice;
        return (
          <span className="inline-flex items-center justify-end gap-1">
            {override !== undefined && (
              <IconButton
                size="sm"
                variant="plain"
                icon={<Icon.Revert size={Icon.ICON_SIZE.sm} />}
                label={t('industry.resetPriceFor', { material: name })}
                onClick={() => onSourcingChange(line.typeID, { overridePrice: undefined })}
              />
            )}
            <SourcingInput
              value={override === undefined ? undefined : roundIsk(override)}
              label={t('industry.priceFor', { material: name })}
              placeholder={line.marketPrice === null ? undefined : maskIsk(line.marketPrice)}
              inputMode="decimal"
              widthClassName="w-24"
              mine={override !== undefined}
              parse={unmaskNumber}
              onCommit={(overridePrice) => onSourcingChange(line.typeID, { overridePrice })}
            />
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
        row.kind === 'job'
          ? isk(row.job.fee)
          : row.line.unpriced
            ? t('common.unknown')
            : isk(row.line.lineCost),
    },
  ];

  return (
    <Panel
      title={t('industry.inventionPage.inputsTitle', { count: model.attempts })}
      padded={false}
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
      <div className="px-3 pt-3 pb-2">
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
