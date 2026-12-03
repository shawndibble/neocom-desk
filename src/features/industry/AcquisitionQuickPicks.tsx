import { useTranslation } from 'react-i18next';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import type { AcquisitionRow, QuickPicks } from './blueprintAcquisitionRows';

interface AcquisitionQuickPicksProps {
  picks: QuickPicks;
  selectedKey: string | null;
  describe: (row: AcquisitionRow) => string;
  placeLine: (row: AcquisitionRow) => string;
  onPick: (row: AcquisitionRow) => void;
}

const ORDER = ['yours', 'cheapest', 'closest', 'original'] as const;

export function AcquisitionQuickPicks({
  picks,
  selectedKey,
  describe,
  placeLine,
  onPick,
}: AcquisitionQuickPicksProps) {
  const { t } = useTranslation();
  const shown = ORDER.flatMap((slot) => {
    const row = picks[slot];
    return row ? [{ slot, row }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <ul
      aria-label={t('industry.bpAcqQuickPicks')}
      className="flex snap-x gap-2 overflow-x-auto max-sm:-mx-1 max-sm:px-1"
    >
      {shown.map(({ slot, row }) => (
        <li key={slot} className="max-sm:min-w-[75%] min-w-36 flex-1 snap-start">
          <button
            type="button"
            aria-pressed={row.key === selectedKey}
            onClick={() => onPick(row)}
            className={cx(
              'flex h-full w-full cursor-pointer flex-col gap-0.5 rounded-xs border bg-panel-2 px-3 py-2 text-left hover:border-line-bright',
              row.key === selectedKey ? 'border-accent' : 'border-line',
              focusRingClassName
            )}
          >
            <span className={eyebrowClassName}>{t(`industry.bpAcqPick.${slot}`)}</span>
            <span className="text-base font-semibold tabular-nums">
              {row.planCost === null
                ? '—'
                : t('industry.bpAcqIsk', { isk: formatIsk(row.planCost) })}
            </span>
            <span className="text-xs">{describe(row)}</span>
            <span className="truncate text-xs text-text-dim">{placeLine(row)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
