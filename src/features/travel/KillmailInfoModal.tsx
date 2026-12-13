import { useEntityInfoBack } from '@/features/entities/useEntityInfoBack';
import { getEntityInfoNavigator } from '@/stores/entityInfoNavigator';
import { KillmailDialog } from './KillmailDialog';
import { useOpenKillFit } from './useOpenKillFit';

export function KillmailInfoModal({ killmailId, hash }: { killmailId: number; hash?: string }) {
  const back = useEntityInfoBack();
  const fit = useOpenKillFit();
  return (
    <KillmailDialog
      request={{ killmailId, hash }}
      closeOnBack={false}
      onBack={back}
      onClose={() => getEntityInfoNavigator()?.close()}
      onOpenFit={(fitting) => void fit.open(fitting)}
      openFailed={fit.failed}
    />
  );
}
