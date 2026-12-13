import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import * as Icon from '@/components/ui/icons';
import type { KillmailRef } from '@/engine/fittings/popularFits';
import { KillmailBody, type LossPricing } from '@/features/travel/KillmailBody';
import { loadKillmailFit } from '@/features/travel/pilotKillmailFit';
import { useTypeLabel } from '@/features/travel/useTypeLabel';
import { killZkillUrl, type PilotKillmail } from '@/lib/zkillboard';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

interface PopularFitKillmailModalProps {
  killmails: readonly KillmailRef[];
  pricing: LossPricing;
  onClose: () => void;
}

export function PopularFitKillmailModal({
  killmails,
  pricing,
  onClose,
}: PopularFitKillmailModalProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const { killmailId, hash } = killmails[index];
  const entry = useMemo(
    (): PilotKillmail => ({ killmailId, hash, side: 'loss', value: null, detail: null }),
    [killmailId, hash]
  );
  const load = useCallback(() => loadKillmailFit(entry), [entry]);
  const read = useKeyedLoad(String(killmailId), load).data;
  const typeLabel = useTypeLabel();

  const stepper = killmails.length > 1 && (
    <div className="flex items-center gap-1">
      <span aria-live="polite" className="text-[0.6875rem] text-text-dim tabular-nums">
        {t('fittings.popular.killmail.position', { n: index + 1, count: killmails.length })}
      </span>
      <IconButton
        size="sm"
        icon={<Icon.Back />}
        label={t('fittings.popular.killmail.newer')}
        disabled={index === 0}
        onClick={() => setIndex(index - 1)}
      />
      <IconButton
        size="sm"
        icon={<Icon.Descend />}
        label={t('fittings.popular.killmail.older')}
        disabled={index === killmails.length - 1}
        onClick={() => setIndex(index + 1)}
      />
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t('fittings.popular.killmail.title')}
      titleActions={stepper || undefined}
      placement="sheet"
    >
      <div className="space-y-3">
        <KillmailBody
          key={killmailId}
          entry={entry}
          detail={read?.ok ? read.detail : null}
          read={read}
          typeLabel={typeLabel}
          pricing={pricing}
          onOpened={onClose}
        />
        <p className="text-xs">
          <ExternalLink href={killZkillUrl(killmailId)}>
            {t('fittings.popular.killmail.zkill')}
          </ExternalLink>
        </p>
      </div>
    </Modal>
  );
}
