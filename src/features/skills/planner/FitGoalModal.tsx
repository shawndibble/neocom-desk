import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Modal } from '@/components/ui';
import { focusRingClassName, inlineLinkClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatLocalDate } from '@/lib/localDate';
import { useTimeZone } from '@/lib/timeFormat';
import { FITTINGS_PATH } from '@/features/fittings/fittingRoutes';
import { isFitGoalPickable, type FitGoalOption } from './fitGoalOptions';

interface FitGoalModalProps {
  open: boolean;
  options: readonly FitGoalOption[];
  onClose: () => void;
  onPick: (option: FitGoalOption) => void;
}

function stateText(option: FitGoalOption, t: TFunction, timeZone?: 'UTC'): string {
  switch (option.state) {
    case 'loading':
      return t('plans.fitGoal.loading');
    case 'unknown':
      return t('plans.fitGoal.unknown');
    case 'flyable-now':
      return t('plans.fitGoal.flyableNow');
    case 'on-date':
      return t('plans.fitGoal.flyableOn', { date: formatLocalDate(option.date, timeZone) });
    case 'missing':
      return t('plans.fitGoal.notByEnd', { count: option.missingLevels });
  }
}

export function FitGoalModal({ open, options, onClose, onPick }: FitGoalModalProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const [confirming, setConfirming] = useState<FitGoalOption | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setConfirming(null);
  }

  function pick(option: FitGoalOption) {
    onPick(option);
    onClose();
  }

  function choose(option: FitGoalOption) {
    if (option.state === 'missing') setConfirming(option);
    else pick(option);
  }

  return (
    <Modal open={open} onClose={onClose} title={t('plans.fitGoal.title')}>
      <div className="space-y-3 text-xs">
        {options.length === 0 ? (
          <EmptyState
            title={t('plans.fitGoal.empty')}
            className="py-4"
            hint={
              <Link to={FITTINGS_PATH} className={inlineLinkClassName} onClick={onClose}>
                {t('plans.fitGoal.openFittings')}
              </Link>
            }
          />
        ) : (
          <ul className="space-y-1">
            {options.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  aria-disabled={!isFitGoalPickable(option) || undefined}
                  onClick={() => {
                    if (isFitGoalPickable(option)) choose(option);
                  }}
                  className={cx(
                    'flex w-full items-center justify-between gap-3 rounded-xs px-2 py-1.5 text-left hover:bg-panel-2 aria-disabled:cursor-default aria-disabled:hover:bg-transparent',
                    focusRingClassName
                  )}
                >
                  <span className="truncate">{option.name}</span>
                  <span className="shrink-0 tabular-nums text-text-dim">
                    {stateText(option, t, timeZone)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {confirming?.state === 'missing' && (
          <div className="space-y-2 rounded-xs border border-line p-2">
            <p>
              {t('plans.fitGoal.confirm', {
                name: confirming.name,
                count: confirming.missingLevels,
              })}
            </p>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" onClick={() => pick(confirming)}>
                {t('plans.fitGoal.confirmAdd')}
              </Button>
              <Button size="sm" onClick={() => setConfirming(null)}>
                {t('plans.milestone.cancel')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
