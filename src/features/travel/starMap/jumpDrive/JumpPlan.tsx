import { useTranslation } from 'react-i18next';
import { Button, Tooltip } from '@/components/ui';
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
  const send = (
    <Button size="sm" disabled={!canSend} onClick={onSend}>
      {t('travel.starMap.jumpDrive.send')}
    </Button>
  );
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
              {t('travel.starMap.jumpDrive.hopFacts', {
                ly: fixed1(row.distanceLy),
                wait: formatDuration(row.waitMinutes * 60),
                fatigue: formatDuration(row.fatigueMinutes * 60),
              })}
              {row.fuel !== null &&
                ` · ${t('travel.starMap.jumpDrive.isotopes', {
                  count: Math.round(row.fuel),
                  isotopes: formatNumber(Math.round(row.fuel)),
                })}`}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onUndo}>
          {t('travel.starMap.jumpDrive.undo')}
        </Button>
        {canSend ? (
          send
        ) : (
          <Tooltip content={t('travel.starMap.jumpDrive.sendBlocked')}>
            <span tabIndex={0}>{send}</span>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
