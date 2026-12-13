import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { Button, Modal } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import type { EsiEndpointId } from '@/esi/registry';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { changeOp, createOp, privateDraft, startTracking } from './fleetStore';
import { readLiveFleets } from './readLiveFleets';

const FLEET_READ: readonly EsiEndpointId[] = ['getCharacterFleet'];

interface TrackFleetDialogProps {
  open: boolean;
  onClose: () => void;
  op?: FleetOp;
  onStarted?: (opId: string) => void;
}

export function TrackFleetDialog({ open, ...props }: TrackFleetDialogProps) {
  return open ? <TrackForm {...props} /> : null;
}

function TrackForm({ onClose, op, onStarted }: Omit<TrackFleetDialogProps, 'open'>) {
  const { t } = useTranslation();
  const active = useActiveCharacter((state) => state.activeCharacterId);
  const boss = useCharacters().find((c) => c.characterId === active);
  const lacks = useCharacterLacksEndpoints(active, FLEET_READ);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ready = boss !== undefined && !lacks;

  const start = async () => {
    if (!boss) return;
    setBusy(true);
    setFailed(false);
    const now = Date.now();
    try {
      const person = { characterId: boss.characterId, name: boss.name };
      const id =
        op?.id ?? (await createOp(privateDraft(t('fleets.dialog.unplannedName'), now), person));
      await changeOp(id, () => ({ bossId: boss.characterId, bossName: boss.name }));
      await startTracking(id, now);
      void readLiveFleets();
      onStarted?.(id);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.dialog.trackTitle')}
      footer={
        <DialogFooter>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            loading={busy}
            aria-disabled={!ready || busy || undefined}
            onClick={() => {
              if (ready && !busy) void start();
            }}
          >
            {t('fleets.dialog.startTracking')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3 p-4 text-sm">
        {!op && <p>{t('fleets.dialog.unplanned')}</p>}
        <p className="text-text-dim">{t('fleets.dialog.trackHint')}</p>
        {active !== null && (
          <GrantNote
            characterId={active}
            endpoints={FLEET_READ}
            title={t('fleets.dialog.readHint')}
          />
        )}
        {failed && <InlineError>{t('fleets.dialog.saveFailed')}</InlineError>}
      </div>
    </Modal>
  );
}
