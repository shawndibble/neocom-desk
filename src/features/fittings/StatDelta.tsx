import { useTranslation } from 'react-i18next';
import { StatChange as StatChangeValue } from '@/components/ui/StatChange';
import { STAT_DIGITS, changeVerdict, FLAG_STATS } from '@/engine/fittings/variationDelta';
import type { StatChange } from '@/engine/fittings/variationDelta';
import { statDeltaValue } from '@/engine/fittings/variationTable';
import { cx } from '@/lib/cx';
import { createNumberFormat } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';

const TONE = { better: 'text-success', worse: 'text-danger', neutral: 'text-text' } as const;
const VALUE = '\u0000';

const formatters = new Map<number, (value: number) => string>();
function formatAt(digits: number, value: number): string {
  let format = formatters.get(digits);
  if (!format) {
    format = createNumberFormat({ maximumFractionDigits: digits });
    formatters.set(digits, format);
  }
  return format(value);
}

function statUnit(change: StatChange, t: Translate): string {
  const [, trail = ''] = t(`fittings.variations.stat.${change.key}`, { value: VALUE }).split(VALUE);
  return trail;
}

export function StatDelta({ change }: { change: StatChange }) {
  const { t } = useTranslation();
  if (change.key === 'capacitor' || FLAG_STATS.has(change.key)) {
    return <StatChangeValue change={change} bare />;
  }
  const delta = statDeltaValue(change);
  if (delta === 0) return <span className="text-text-dim">—</span>;
  const verdict = changeVerdict(change);
  const sign = delta > 0 ? '+' : '−';
  return (
    <span className={cx('tabular-nums', TONE[verdict])} data-verdict={verdict}>
      {sign}
      {formatAt(STAT_DIGITS[change.key], Math.abs(delta))}
      {statUnit(change, t)}
      {verdict !== 'neutral' && (
        <span className="sr-only">, {t(`fittings.statChange.${verdict}`)}</span>
      )}
    </span>
  );
}
