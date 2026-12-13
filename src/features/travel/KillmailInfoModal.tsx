import { useEntityInfoBack } from '@/features/entities/useEntityInfoBack';
import { getEntityInfoNavigator, knownKillmail } from '@/stores/entityInfoNavigator';
import { KillmailDialog } from './KillmailDialog';
import { useOpenKillFit } from './useOpenKillFit';

export function KillmailInfoModal({ killmailId, hash }: { killmailId: number; hash?: string }) {
  const back = useEntityInfoBack();
  const fit = useOpenKillFit();
  const known = knownKillmail(killmailId);
  return (
    <KillmailDialog
      request={{ killmailId, hash, detail: known?.detail }}
      zkbValue={known?.value ?? null}
      closeOnBack={false}
      onBack={back}
      onClose={() => getEntityInfoNavigator()?.close()}
      onOpenFit={(fitting) => void fit.open(fitting)}
      openFailed={fit.failed}
    />
  );
}
