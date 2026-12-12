import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, DataTableDenseCell, TypeIcon } from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { DemandMark } from './DemandMark';
import { HaulingFlagWord } from './HaulingFlagWord';
import { formatSignedPct } from './format';
import { formatDaysToSell, type HaulingViewRow } from './haulingView';

export function TripTickCell({
  name,
  checked,
  onChange,
}: {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className={touchCheckboxLabelClassName}>
      <Checkbox
        aria-label={t('market.hauling.selectRow', { item: name })}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export function HaulingItemCell({
  typeId,
  name,
  flags,
  cards,
  note,
  listed,
}: {
  typeId: number;
  name: string;
  flags: HaulingViewRow['flags'];
  cards: boolean;
  note?: string | null;
  listed?: number;
}) {
  const { t } = useTranslation();
  const nameAndNotes = (
    <span className="flex min-w-0 flex-col">
      <span
        className={entityLinkClassName(
          cx('min-w-0 font-medium leading-snug break-words', cards && 'line-clamp-2')
        )}
      >
        {name}
      </span>
      {(flags.length > 0 || note || listed !== undefined) && (
        <span className="flex flex-wrap gap-x-2 leading-tight">
          {listed !== undefined && (
            <span className="text-[0.6875rem] font-normal whitespace-nowrap text-text-dim">
              {t('market.hauling.youList', { units: formatCount(listed) })}
            </span>
          )}
          {note && <span className="text-[0.6875rem] text-text-dim">{note}</span>}
          {flags.map((flag) => (
            <HaulingFlagWord key={flag} flag={flag} />
          ))}
        </span>
      )}
    </span>
  );
  if (cards) return nameAndNotes;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <TypeIcon typeId={typeId} size={32} className="size-6 shrink-0" />
      {nameAndNotes}
    </span>
  );
}

export function HaulingDaysCell({
  row,
  demandShown,
}: {
  row: HaulingViewRow;
  demandShown: boolean;
}) {
  const { t } = useTranslation();
  if (row.mode !== 'list') return null;
  return (
    <DataTableDenseCell>
      <DemandMark demand={row.demand.demand} daysWithTrades={row.demand.daysWithTrades} />
      {formatDaysToSell(row.sale.daysToSell)}
      <span className={demandShown ? 'text-xs text-text-dim' : 'sr-only'}>
        · {t(`market.hauling.demand.${row.demand.demand}`)}
      </span>
    </DataTableDenseCell>
  );
}

export function ProfitWithMargin({ profit, marginPct }: { profit: ReactNode; marginPct: number }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col items-end leading-tight">
      <span className="font-semibold">{profit}</span>
      <span className="text-[0.6875rem] text-text-dim">
        {t('market.hauling.itemDetail.margin', { pct: formatSignedPct(marginPct, 1) })}
      </span>
    </span>
  );
}
