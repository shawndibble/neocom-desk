import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import * as Icon from '@/components/ui/icons';
import type { KillmailRef } from '@/engine/fittings/popularFits';
import type { Fitting } from '@/engine/fittings/types';
import { KillmailBody } from '@/features/travel/KillmailBody';
import type { LossPricing } from '@/features/travel/LossSummary';
import { KillAttackers, KillSummary } from '@/features/travel/KillReport';
import { useKillReport } from '@/features/travel/useKillReport';
import { loadKillmailFit } from '@/features/travel/pilotKillmailFit';
import { useTypeLabel } from '@/features/travel/useTypeLabel';
import { killZkillUrl, type PilotKillmail } from '@/lib/zkillboard';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { cx } from '@/lib/cx';

interface PopularFitKillmailModalProps {
  killmails: readonly KillmailRef[];
  pricing: LossPricing;
  onClose: () => void;
  onOpenFit: (fitting: Fitting) => void;
}

export function PopularFitKillmailModal({
  killmails,
  pricing,
  onClose,
  onOpenFit,
}: PopularFitKillmailModalProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const { killmailId, hash } = killmails[index];
  const entry = useMemo(
    (): PilotKillmail => ({ killmailId, hash, side: 'loss', value: null, detail: null }),
    [killmailId, hash]
  );
  const load = useCallback(
    () => loadKillmailFit(entry).then((result) => ({ of: entry.killmailId, result })),
    [entry]
  );
  const shown = useKeptLoad(useKeyedLoad(String(killmailId), load)).data;
  const read = shown?.result;
  const stale = shown !== undefined && shown.of !== killmailId;
  const typeLabel = useTypeLabel();

  const detail = read?.ok ? read.detail : null;
  const report = useKillReport(detail);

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
    <Modal
      open
      onClose={onClose}
      title={t('fittings.popular.killmail.title')}
      titleActions={stepper || undefined}
      placement="medium"
    >
      <div className="space-y-3">
        <div inert={stale} aria-busy={stale} className={cx('space-y-3', stale && 'opacity-50')}>
          {detail !== null && typeLabel !== null && (
            <KillSummary detail={detail} report={report} typeLabel={typeLabel} />
          )}
          <KillmailBody
            entry={entry}
            detail={detail}
            read={read}
            typeLabel={typeLabel}
            pricing={pricing}
            onOpenFit={(fitting) => {
              if (!stale) onOpenFit(fitting);
            }}
          />
          {detail !== null && typeLabel !== null && (
            <KillAttackers detail={detail} report={report} typeLabel={typeLabel} />
          )}
        </div>
        <p className="text-xs">
          <ExternalLink href={killZkillUrl(killmailId)}>
            {t('fittings.popular.killmail.zkill')}
          </ExternalLink>
        </p>
      </div>
    </Modal>
  );
}
