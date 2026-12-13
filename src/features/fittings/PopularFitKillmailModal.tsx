import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, LiveNote, Modal, Spinner } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import * as Icon from '@/components/ui/icons';
import type { KillmailRef } from '@/engine/fittings/popularFits';
import type { Fitting } from '@/engine/fittings/types';
import { FittingModuleList } from './FittingModuleList';
import type { TypeLabel } from '@/features/travel/KillmailBody';
import { LossBreakdown } from '@/features/travel/LossSummary';
import { useNetLoss, type LossPricing } from '@/features/travel/useNetLoss';
import { KillAttackers, KillDrops, KillHero } from '@/features/travel/KillReport';
import { useKillReport } from '@/features/travel/useKillReport';
import { loadKillmailFit } from '@/features/travel/pilotKillmailFit';
import { useTypeLabel } from '@/features/travel/useTypeLabel';
import { killZkillUrl, type KillmailDetail, type PilotKillmail } from '@/lib/zkillboard';
import { useIsPhone } from '@/lib/useIsPhone';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { cx } from '@/lib/cx';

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
  const phone = useIsPhone();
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

  const fitting = read?.ok ? read.fitting : null;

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
      placement={phone ? 'sheet-full' : 'wide'}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <ExternalLink href={killZkillUrl(killmailId)} className="text-xs">
            {t('fittings.popular.killmail.zkill')}
          </ExternalLink>
          {fitting !== null && (
            <Button
              variant="primary"
              aria-disabled={stale || undefined}
              onClick={() => {
                if (!stale) onOpenFit(fitting);
              }}
            >
              {t('travel.pilot.recent.openInFittings')}
            </Button>
          )}
        </div>
      }
    >
      <div inert={stale} aria-busy={stale} className={cx(stale && 'opacity-50')}>
        {read === undefined || typeLabel === null ? (
          <Spinner block="page" label={t('travel.pilot.recent.fitLoading')} />
        ) : !read.ok ? (
          <LiveNote className="text-xs text-warning">{t('travel.pilot.recent.fitFailed')}</LiveNote>
        ) : (
          <KillmailReport
            detail={read.detail}
            fitting={read.fitting}
            pricing={pricing}
            fitPrice={fitPrice}
            typeLabel={typeLabel}
          />
        )}
      </div>
    </Modal>
  );
}

function KillmailReport({
  detail,
  fitting,
  pricing,
  fitPrice,
  typeLabel,
}: {
  detail: KillmailDetail;
  fitting: Fitting | null;
  pricing: LossPricing;
  fitPrice: ReactNode;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const report = useKillReport(detail);
  const cost = useNetLoss(detail, null, pricing);
  return (
    <div className="space-y-3">
      <KillHero detail={detail} report={report} fitPrice={fitPrice} typeLabel={typeLabel} />
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <KillAttackers detail={detail} report={report} typeLabel={typeLabel} />
          <LossBreakdown state={cost} />
          <KillDrops detail={detail} typeLabel={typeLabel} />
        </div>
        <div className="min-w-0">
          {fitting === null ? (
            <p className="text-xs text-text-dim">{t('travel.pilot.recent.noFit')}</p>
          ) : (
            <FittingModuleList fitting={fitting} typeName={typeLabel} linkNames stacked />
          )}
        </div>
      </div>
    </div>
  );
}
