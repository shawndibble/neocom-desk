import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LiveNote, Modal, Spinner } from '@/components/ui';
import { matchLossToPayout } from '@/engine/losses/netLoss';
import { KillmailDialog } from '@/features/travel/KillmailDialog';
import { useOpenKillFit } from '@/features/travel/useOpenKillFit';
import { parseInstant } from '@/engine/esiInstant';
import { fetchPilotKillmailHistory, type PilotKillmail } from '@/lib/zkillboard';

type Found =
  | { state: 'loading' }
  | { state: 'failed' }
  | { state: 'none'; olderThanList: boolean }
  | { state: 'found'; entry: PilotKillmail };

interface InsuranceLossModalProps {
  payoutDate: string;
  characterId: number;
  onClose: () => void;
}

export function InsuranceLossModal({ payoutDate, characterId, onClose }: InsuranceLossModalProps) {
  const { t } = useTranslation();
  const [found, setFound] = useState<Found>({ state: 'loading' });
  const fit = useOpenKillFit();

  useEffect(() => {
    let cancelled = false;
    const payoutMs = parseInstant(payoutDate);
    void (async () => {
      const history = await fetchPilotKillmailHistory(characterId);
      if (cancelled) return;
      if (!history.ok || payoutMs === null) return setFound({ state: 'failed' });
      const losses = history.entries.flatMap((entry) => {
        const timeMs = entry.side === 'loss' ? parseInstant(entry.detail?.time ?? undefined) : null;
        return timeMs === null ? [] : [{ entry, timeMs }];
      });
      const match = matchLossToPayout(losses, payoutMs);
      if (match === null) {
        const olderThanList = history.reachesBackTo !== null && payoutMs < history.reachesBackTo;
        return setFound({ state: 'none', olderThanList });
      }
      if (!cancelled) setFound({ state: 'found', entry: match.entry });
    })();
    return () => {
      cancelled = true;
    };
  }, [payoutDate, characterId]);

  if (found.state === 'found') {
    const { killmailId, hash, detail, value } = found.entry;
    return (
      <KillmailDialog
        request={{ killmailId, hash, detail }}
        zkbValue={value}
        onClose={onClose}
        onOpenFit={(fitting) => void fit.open(fitting)}
        openFailed={fit.failed}
      />
    );
  }

  return (
    <Modal open onClose={onClose} title={t('wallet.insuranceLoss.title')} placement="sheet">
      {found.state === 'loading' && (
        <Spinner size="sm" delayMs={200} label={t('wallet.insuranceLoss.loading')} />
      )}
      {found.state === 'failed' && (
        <LiveNote className="text-sm text-warning">{t('wallet.insuranceLoss.failed')}</LiveNote>
      )}
      {found.state === 'none' && (
        <p className="text-sm text-text-dim">
          {t(found.olderThanList ? 'wallet.insuranceLoss.noneOlder' : 'wallet.insuranceLoss.none')}
        </p>
      )}
    </Modal>
  );
}
