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
import { hasShoppingList } from '@/engine/industry/shoppingList';
import type { MaterialSourcing, MaterialSourcingMap } from '@/engine/industry/types';
import { formatCount } from '@/lib/formatCount';
import { maskIsk, roundIsk } from '@/lib/isk';
import { unmaskCount, unmaskNumber } from '@/lib/numberMask';
import type { TradeHub } from '@/market/hubs';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type {
  InventionInputLine,
  InventionJobLine,
  InventionPlanModel,
} from './inventionPlanModel';
import { NotApplicable } from './NotApplicable';
import { PlanMaterialsActions } from './PlanMaterialsActions';
import { SourcingInput } from './SourcingInput';
import type { useShoppingListCopy } from './useShoppingListCopy';

type InputRow =
  | { kind: 'item'; key: string; line: InventionInputLine }
  | { kind: 'job'; key: string; job: InventionJobLine };

interface InventionInputsPanelProps {
  model: InventionPlanModel;
  catalog: BlueprintCatalog;
  hub: TradeHub;
  sourcing: MaterialSourcingMap | undefined;
  shopping: ReturnType<typeof useShoppingListCopy>;
  onSourcingChange: (typeID: number, patch: MaterialSourcing) => void;
}

export function InventionInputsPanel({
  model,
  catalog,
  hub,
  sourcing,
  shopping,
  onSourcingChange,
}: InventionInputsPanelProps) {
  const { t } = useTranslation();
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
      headerCellClassName: 'w-28',
      headerTooltip: t('industry.inventionPage.haveHint'),
      render: (row) => {
        if (row.kind === 'job') return null;
        const owned = sourcing?.[row.line.typeID]?.ownedQuantity;
        return (
          <SourcingInput
            value={owned}
            label={t('industry.errands.haveFor', { material: nameFor(row.line.typeID) })}
            inputMode="numeric"
            widthClassName="w-20"
            placeholder="0"
            mine={owned !== undefined && owned > 0}
            parse={unmaskCount}
            onCommit={(ownedQuantity) => onSourcingChange(row.line.typeID, { ownedQuantity })}
          />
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
    </Panel>
  );
}
