import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { LiveNote } from '@/components/ui/LiveStatus';
import { BREAK_EVEN_MAX_RUNS } from '@/engine/industry/breakEvenRuns';
import { formatDuration } from '@/lib/duration';
import { formatNumber } from '@/lib/numberLocale';
import { parseOrKeep } from './planInputParsers';
import { SourcingInput } from './SourcingInput';

interface PlanRunsControlProps {
  runs: number;
  onRunsChange: (runs: number) => void;
  seconds: number | null;
  profit: number | null;
  findBreakEven: (() => number | null) | null;
  stockRuns?: { runs: number; limitingName: string | null } | null;
}

export function PlanRunsControl({
  runs,
  onRunsChange,
  seconds,
  profit,
  findBreakEven,
  stockRuns = null,
}: PlanRunsControlProps) {
  const { t } = useTranslation();
  const [noBreakEvenAt, setNoBreakEvenAt] = useState<{
    runs: number;
    profit: number | null;
  } | null>(null);
  const coveredStock = stockRuns && stockRuns.runs > 0 ? stockRuns : null;
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm text-text-dim">
      <CountInput value={runs} label={t('industry.runs')} min={1} onCommit={onRunsChange} />
      <span aria-hidden="true">{t('industry.hero.runsUnit', { count: runs })}</span>
      {seconds !== null && (
        <>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatDuration(seconds)}</span>
        </>
      )}
      {findBreakEven && (
        <Button
          size="sm"
          onClick={() => setNoBreakEvenAt(findBreakEven() === null ? { runs, profit } : null)}
        >
          {t('industry.breakEvenRuns')}
        </Button>
      )}
      {coveredStock && (
        <span className="flex flex-wrap items-center gap-2" data-testid="stock-runs">
          <span aria-hidden="true">·</span>
          <span className="text-xs">
            {t(
              coveredStock.limitingName === null
                ? 'industry.stockRuns.covers'
                : 'industry.stockRuns.coversLimited',
              {
                count: coveredStock.runs,
                runs: formatNumber(coveredStock.runs),
                name: coveredStock.limitingName,
              }
            )}
          </span>
          {coveredStock.runs !== runs && (
            <Button size="sm" onClick={() => onRunsChange(coveredStock.runs)}>
              {t('industry.stockRuns.set', { runs: formatNumber(coveredStock.runs) })}
            </Button>
          )}
        </span>
      )}
      {noBreakEvenAt?.runs === runs && noBreakEvenAt.profit === profit && (
        <LiveNote as="span" className="text-xs">
          {t('industry.breakEvenRunsNone', { max: formatNumber(BREAK_EVEN_MAX_RUNS) })}
        </LiveNote>
      )}
    </span>
  );
}

export function CountInput({
  value,
  label,
  min,
  onCommit,
}: {
  value: number;
  label: string;
  min: number;
  onCommit: (value: number) => void;
}) {
  return (
    <SourcingInput
      value={value}
      label={label}
      inputMode="numeric"
      widthClassName="w-16"
      parse={(raw) => parseOrKeep(value, raw, (n) => Math.max(min, Math.round(n)))}
      onCommit={(next) => {
        if (next !== undefined && next !== value) onCommit(next);
      }}
    />
  );
}
