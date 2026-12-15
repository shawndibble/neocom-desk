import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { KillmailRef } from '@/engine/fittings/popularFits';
import type { Fitting } from '@/engine/fittings/types';
import { KillmailDialog } from '@/features/travel/KillmailDialog';
import type { LossPricing } from '@/features/travel/LossSummary';

interface PopularFitKillmailModalProps {
  killmails: readonly KillmailRef[];
  pricing: LossPricing;
  fitPrice?: ReactNode;
  onClose: () => void;
  onOpenFit: (fitting: Fitting) => void;
}

export function PopularFitKillmailModal({
  killmails,
  pricing,
  fitPrice,
  onClose,
  onOpenFit,
}: PopularFitKillmailModalProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const { killmailId, hash } = killmails[index];

  const stepper = killmails.length > 1 && (
    <div className="flex items-center gap-1">
      <span aria-live="polite" className="text-[0.6875rem] text-text-dim tabular-nums">
        {t('fittings.popular.killmail.position', { n: index + 1, count: killmails.length })}
      </span>
      <IconButton
        icon={<Icon.Back />}
        label={t('fittings.popular.killmail.newer')}
        aria-disabled={index === 0 || undefined}
        onClick={() => setIndex(Math.max(0, index - 1))}
      />
      <IconButton
        icon={<Icon.Descend />}
        label={t('fittings.popular.killmail.older')}
        aria-disabled={index === killmails.length - 1 || undefined}
        onClick={() => setIndex(Math.min(killmails.length - 1, index + 1))}
      />
    </div>
  );

  return (
    <KillmailDialog
      request={{ killmailId, hash }}
      pricing={pricing}
      fitPrice={fitPrice}
      titleActions={stepper || undefined}
      onClose={onClose}
      onOpenFit={onOpenFit}
    />
  );
}
