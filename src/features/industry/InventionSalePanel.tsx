import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, IskFigureGroup, Panel, type DataTableColumn } from '@/components/ui';
import { iskToneClass } from '@/features/character/format';
import { formatIskCompact, roundIsk } from '@/lib/isk';
import { unmaskNumber } from '@/lib/numberMask';
import { loadContractPlace, useIdLookup } from './contractPlaces';
import type { InventionAskRow } from './inventionPlanEdits';
import { isComparableAsk, type InventionPlanModel } from './inventionPlanModel';
import { SourcingInput } from './SourcingInput';

const ASKS_SHOWN = 8;

interface InventionSalePanelProps {
  model: InventionPlanModel;
  asks: readonly InventionAskRow[];
  onSalePriceChange: (price: number | undefined) => void;
}

export function InventionSalePanel({ model, asks, onSalePriceChange }: InventionSalePanelProps) {
  const { t } = useTranslation();
  const shown = asks.filter((ask) => isComparableAsk(ask, model.using)).slice(0, ASKS_SHOWN);
  const places = useIdLookup([...new Set(shown.map((a) => a.locationId))], loadContractPlace);
  const { pricePerCopy, marginPerCopy, lowestAsk } = model.sale;

  const columns: DataTableColumn<InventionAskRow>[] = [
    {
      id: 'copy',
      header: t('industry.inventionPage.askCopyColumn'),
      primary: true,
      render: (row) =>
        t('industry.inventionPage.askCopy', {
          runs: t('industry.inventionPage.runsCount', { count: row.runs }),
          me: row.me,
          te: row.te,
        }),
    },
    {
      id: 'asking',
      header: t('industry.inventionPage.askingColumn'),
      align: 'right',
      className: 'tabular-nums',
      render: (row) => <IskAmount value={row.price} />,
    },
    {
      id: 'perRun',
      header: t('industry.inventionPage.perRun'),
      align: 'right',
      className: 'tabular-nums',
      render: (row) => <IskAmount value={row.price / row.runs} />,
    },
    {
      id: 'where',
      header: t('industry.bpAcqColWhere'),
      render: (row) => places?.get(row.locationId)?.name ?? '—',
    },
  ];

  return (
    <Panel title={t('industry.inventionPage.saleTitle')} padded={false}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
        <label className="flex items-center gap-2 text-xs text-text-dim">
          {t('industry.inventionPage.yourPrice')}
          <SourcingInput
            value={pricePerCopy === null ? undefined : roundIsk(pricePerCopy)}
            label={t('industry.inventionPage.yourPrice')}
            placeholder={lowestAsk === null ? undefined : formatIskCompact(lowestAsk)}
            inputMode="decimal"
            widthClassName="w-28"
            mine={pricePerCopy !== null}
            parse={unmaskNumber}
            onCommit={onSalePriceChange}
          />
        </label>
        {marginPerCopy !== null && (
          <span>
            {t('industry.inventionPage.margin')}{' '}
            <span className={iskToneClass(marginPerCopy)}>
              {marginPerCopy > 0 ? '+' : ''}
              <IskAmount value={marginPerCopy} />
            </span>{' '}
            {t('industry.inventionPage.perCopy')}
          </span>
        )}
        <span className="text-xs text-text-dim">
          {lowestAsk === null
            ? t('industry.inventionPage.noAsks')
            : t('industry.inventionPage.lowestAsk', {
                price: formatIskCompact(lowestAsk),
                count: model.sale.askCount,
              })}
        </span>
      </div>
      {shown.length > 0 && (
        <IskFigureGroup>
          <DataTable
            label={t('industry.inventionPage.asksLabel')}
            columns={columns}
            rows={shown}
            rowKey={(row) => row.contractId}
            density="compact"
            stackLayout="dense"
          />
        </IskFigureGroup>
      )}
    </Panel>
  );
}
