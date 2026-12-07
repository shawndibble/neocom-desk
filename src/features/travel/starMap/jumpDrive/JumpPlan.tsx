import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { formatDuration } from '@/lib/duration';
import { fixed1 } from '@/lib/fixedFormat';
import { formatNumber } from '@/lib/numberLocale';

export interface JumpPlanRow {
  key: number;
  from: string;
  to: string;
  distanceLy: number;
  fuel: number | null;
  waitMinutes: number;
  fatigueMinutes: number;
}

interface JumpPlanProps {
  rows: readonly JumpPlanRow[];
  canSend: boolean;
  onUndo: () => void;
  onSend: () => void;
}

export function JumpPlan({ rows, canSend, onUndo, onSend }: JumpPlanProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  return (
    <div className="basis-full space-y-1.5 border-t border-line pt-1.5">
      <ol
        aria-label={t('travel.starMap.jumpDrive.plan')}
        className="max-h-40 space-y-1 overflow-y-auto"
      >
        {rows.map((row, index) => (
          <li key={`${index}-${row.key}`} className="min-w-0">
            <div className="truncate font-semibold">
              {t('travel.starMap.jumpDrive.hop', { from: row.from, to: row.to })}
            </div>
            <div className="text-xs text-text-dim tabular-nums">
              {t(
                row.waitMinutes >= 1
                  ? 'travel.starMap.jumpDrive.hopFacts'
                  : 'travel.starMap.jumpDrive.hopFactsNoWait',
                {
                  ly: fixed1(row.distanceLy),
                  wait: formatDuration(row.waitMinutes * 60),
                  fatigue: formatDuration(row.fatigueMinutes * 60),
                }
              )}
              {row.fuel !== null && (
                <span className="whitespace-nowrap">
                  {' · '}
                  {t('travel.starMap.jumpDrive.isotopes', {
                    count: Math.round(row.fuel),
                    isotopes: formatNumber(Math.round(row.fuel)),
                  })}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onUndo}>
          {t('travel.starMap.jumpDrive.undo')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!canSend}
          aria-describedby={canSend ? undefined : reasonId}
          onClick={onSend}
        >
          {t('travel.starMap.jumpDrive.send')}
        </Button>
      </div>
      {!canSend && (
        <p id={reasonId} className="text-xs text-text-dim">
          {t('travel.starMap.jumpDrive.sendBlocked')}
        </p>
      )}
    </div>
  );
}
