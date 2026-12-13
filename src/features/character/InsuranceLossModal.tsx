import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { LiveNote, Modal, Spinner } from '@/components/ui';
import { matchLossToPayout } from '@/engine/losses/netLoss';
import { KillmailDialog } from '@/features/travel/KillmailDialog';
import { useOpenKillFit } from '@/features/travel/useOpenKillFit';
import { parseInstant } from '@/engine/esiInstant';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { fetchPilotKillmailHistory, type PilotKillmail } from '@/lib/zkillboard';

type Found =
  | { state: 'failed' }
  | { state: 'none'; olderThanList: boolean }
  | { state: 'found'; entry: PilotKillmail };

async function findLoss(characterId: number, payoutDate: string): Promise<Found> {
  const payoutMs = parseInstant(payoutDate);
  const history = await fetchPilotKillmailHistory(characterId);
  if (!history.ok || payoutMs === null) return { state: 'failed' };
  const losses = history.entries.flatMap((entry) => {
    const timeMs = entry.side === 'loss' ? parseInstant(entry.detail?.time ?? undefined) : null;
    return timeMs === null ? [] : [{ entry, timeMs }];
  });
  const match = matchLossToPayout(losses, payoutMs);
  if (match !== null) return { state: 'found', entry: match.entry };
  const olderThanList = history.reachesBackTo !== null && payoutMs < history.reachesBackTo;
  return { state: 'none', olderThanList };
}

interface InsuranceLossModalProps {
  payoutDate: string;
  characterId: number;
  onClose: () => void;
}

export function InsuranceLossModal({ payoutDate, characterId, onClose }: InsuranceLossModalProps) {
  const { t } = useTranslation();
  const fit = useOpenKillFit();
  const load = useCallback(() => findLoss(characterId, payoutDate), [characterId, payoutDate]);
  const search = useKeyedLoad(`${characterId}:${payoutDate}`, load);
  const found: Found | { state: 'loading' } = search.data ?? {
    state: search.status === 'failed' ? 'failed' : 'loading',
  };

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
