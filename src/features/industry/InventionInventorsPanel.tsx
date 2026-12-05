import { useTranslation } from 'react-i18next';
import { DataTable, Panel, type DataTableColumn } from '@/components/ui';
import { unmaskCount } from '@/lib/numberMask';
import { formatPercent } from './format';
import type { InventionInventorRow, InventionPlanModel } from './inventionPlanModel';
import { SourcingInput } from './SourcingInput';

interface InventionInventorsPanelProps {
  model: InventionPlanModel;
  leadId: number | null;
  slotsKnown: boolean;
  onAttemptsChange: (attempts: Record<number, number>) => void;
}

export function InventionInventorsPanel({
  model,
  leadId,
  slotsKnown,
  onAttemptsChange,
}: InventionInventorsPanelProps) {
  const { t } = useTranslation();
  const commit = (characterId: number, attempts: number) =>
    onAttemptsChange(
      Object.fromEntries(
        model.inventors.map((i) => [
          i.characterId,
          i.characterId === characterId ? attempts : i.attempts,
        ])
      )
    );

  const columns: DataTableColumn<InventionInventorRow>[] = [
    {
      id: 'name',
      header: t('industry.inventionPage.inventorColumn'),
      primary: true,
      render: (row) => (
        <span>
          {row.name}
          {model.copyFirst && row.characterId === leadId && (
            <span className="block text-[0.6875rem] text-text-dim">
              {t('industry.inventionPage.alsoCopies')}
            </span>
          )}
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
      id: 'slots',
      header: t('industry.inventionPage.slotsColumn'),
      align: 'right',
      className: 'tabular-nums',
      render: (row) =>
        slotsKnown
          ? t('industry.inventionPage.slotsFree', { free: row.freeSlots, max: row.maxSlots })
          : '—',
    },
    {
      id: 'attempts',
      header: t('industry.inventionPage.attemptsColumn'),
      align: 'right',
      render: (row) => (
        <SourcingInput
          value={row.attempts}
          label={t('industry.inventionPage.attemptsFor', { name: row.name })}
          inputMode="numeric"
          widthClassName="w-16"
          parse={(raw) => unmaskCount(raw) ?? 0}
          onCommit={(attempts) => {
            if (attempts !== undefined && attempts !== row.attempts)
              commit(row.characterId, attempts);
          }}
        />
      ),
    },
  ];

  return (
    <Panel title={t('industry.inventionPage.inventorsTitle')} padded={false}>
      {model.inventors.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-text-dim">
          {t('industry.inventionPage.noInventors')}
        </p>
      ) : (
        <DataTable
          label={t('industry.inventionPage.inventorsTitle')}
          columns={columns}
          rows={model.inventors}
          rowKey={(row) => row.characterId}
          density="compact"
          responsive="table"
        />
      )}
    </Panel>
  );
}
