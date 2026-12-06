import { useTranslation } from 'react-i18next';
import {
  DataTable,
  IskAmount,
  IskFigureGroup,
  Panel,
  SegmentedControl,
  type DataTableColumn,
} from '@/components/ui';
import { TableScroll } from '@/components/ui/TableScroll';
import { textActionClassName } from '@/components/ui/textActionClassName';
import type { InventionRankBasis } from '@/engine/industry/types';
import { iskToneClass } from '@/features/character/format';
import { useIsPhone } from '@/lib/useIsPhone';
import { formatPercent } from './format';
import type { InventionDecryptorRow, InventionPlanModel } from './inventionPlanModel';
import { PickCell, PickTag } from './PickCell';

const rowKey = (row: InventionDecryptorRow) => String(row.decryptorTypeID ?? 'none');

interface InventionDecryptorPanelProps {
  model: InventionPlanModel;
  productName: string;
  onRankForChange: (rankFor: InventionRankBasis) => void;
  onPick: (decryptorTypeID: number | null | undefined) => void;
}

export function InventionDecryptorPanel({
  model,
  productName,
  onRankForChange,
  onPick,
}: InventionDecryptorPanelProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const nameOf = (row: InventionDecryptorRow) => row.name ?? t('industry.invention.noDecryptor');
  const pick = (row: InventionDecryptorRow) => onPick(row.auto ? undefined : row.decryptorTypeID);
  const isk = (value: number | null) => (value === null ? '—' : <IskAmount value={value} />);
  const auto = model.decryptors.find((d) => d.auto) ?? null;

  const columns: DataTableColumn<InventionDecryptorRow>[] = [
    {
      id: 'name',
      header: t('industry.inventionPage.decryptorColumn'),
      primary: true,
      stickyStart: true,
      render: (row) => (
        <span className="inline-flex items-center gap-1.5">
          {nameOf(row)}
          {isPhone && <PickTag using={row.using} auto={row.auto} />}
        </span>
      ),
    },
    {
      id: 'chance',
      header: t('industry.inventionPage.chanceColumn'),
      align: 'right',
      className: 'tabular-nums',
      render: (row) => formatPercent(row.chance * 100),
    },
    {
      id: 'runs',
      header: t('industry.inventionPage.runsColumn'),
      align: 'right',
      className: 'tabular-nums',
      render: (row) => row.runs,
    },
    {
      id: 'meTe',
      header: t('industry.bpAcqColTier'),
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      phoneHidden: true,
      render: (row) => `${row.me} / ${row.te}`,
    },
    {
      id: 'costCopy',
      header: t('industry.inventionPage.costCopyColumn'),
      align: 'right',
      className: 'tabular-nums',
      phoneHidden: true,
      render: (row) => isk(row.costPerCopy),
    },
    {
      id: 'costRun',
      header: t('industry.inventionPage.costRunColumn'),
      align: 'right',
      className: 'tabular-nums',
      phoneHidden: true,
      render: (row) => isk(row.costPerRun),
    },
    model.rankFor === 'build'
      ? {
          id: 'score',
          header: t('industry.inventionPage.buildCostColumn'),
          headerTooltip: t('industry.inventionPage.buildCostHint', { product: productName }),
          align: 'right',
          className: 'tabular-nums',
          render: (row) => isk(row.score),
        }
      : {
          id: 'score',
          header: t('industry.inventionPage.marginColumn'),
          headerTooltip: t('industry.inventionPage.marginHint'),
          align: 'right',
          className: 'tabular-nums',
          render: (row) =>
            row.score === null ? (
              '—'
            ) : (
              <span className={iskToneClass(row.score)}>
                {row.score > 0 ? '+' : ''}
                <IskAmount value={row.score} />
              </span>
            ),
        },
    ...(isPhone
      ? []
      : [
          {
            id: 'pick',
            header: t('industry.bpAcqColPick'),
            align: 'right',
            render: (row) => (
              <PickCell
                using={row.using}
                auto={row.auto}
                useLabel={t('industry.inventionPage.useDecryptor', { name: nameOf(row) })}
                onPick={() => pick(row)}
              />
            ),
          } satisfies DataTableColumn<InventionDecryptorRow>,
        ]),
  ];

  return (
    <Panel
      title={t('industry.inventionPage.decryptorTitle')}
      padded={false}
      actions={
        <SegmentedControl
          label={t('industry.inventionPage.rankFor')}
          size="sm"
          options={[
            { value: 'build', label: t('industry.inventionPage.rankBuild') },
            { value: 'sell', label: t('industry.inventionPage.rankSell') },
          ]}
          value={model.rankFor}
          onChange={onRankForChange}
        />
      }
    >
      <IskFigureGroup>
        <TableScroll>
          <DataTable
            label={t('industry.inventionPage.decryptorsLabel')}
            columns={columns}
            rows={model.decryptors}
            rowKey={rowKey}
            selectedRowKey={rowKey(model.using)}
            onRowClick={pick}
            density="compact"
            responsive="table"
          />
        </TableScroll>
      </IskFigureGroup>
      {model.decryptorPicked && !model.using.auto && auto && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-xs text-text-dim">
          <span>
            {t('industry.inventionPage.pickedNote', {
              picked: nameOf(model.using),
              auto: nameOf(auto),
            })}
          </span>
          <button type="button" className={textActionClassName()} onClick={() => onPick(undefined)}>
            {t('industry.inventionPage.backToAuto')}
          </button>
        </p>
      )}
    </Panel>
  );
}
