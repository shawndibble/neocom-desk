import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { Button, Modal } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import type { FleetOp, FleetOutcome } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { useCurrentSystem } from '@/features/route/currentSystem';
import { useSystemName } from '@/features/route/useSolarSystems';
import type { EsiEndpointId } from '@/esi/registry';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { changeOp, createOp, privateDraft, recordOutcome, startTracking } from './fleetStore';
import { readFleet } from './readFleet';

const FLEET_READ: readonly EsiEndpointId[] = ['getCharacterFleet', 'getFleetMembers'];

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
  const current = useCurrentSystem();
  const here = useSystemName(op ? null : current.systemId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refusal, setRefusal] = useState<Exclude<FleetOutcome['kind'], 'members'> | null>(null);
  const ready = boss !== undefined && !lacks;

  const start = async () => {
    if (!boss) return;
    setBusy(true);
    setFailed(false);
    setRefusal(null);
    try {
      const outcome = await readFleet(boss.characterId, null);
      if (outcome.kind !== 'members') {
        setRefusal(outcome.kind);
        setBusy(false);
        return;
      }
      const now = Date.now();
      const person = { characterId: boss.characterId, name: boss.name };
      const id =
        op?.id ??
        (await createOp(
          { ...privateDraft(t('fleets.dialog.unplannedName'), now), formUp: here ?? '' },
          person
        ));
      await changeOp(id, () => ({ bossId: boss.characterId, bossName: boss.name }));
      await startTracking(id, now);
      await recordOutcome(id, outcome, Date.now());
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
        {refusal && (
          <InlineError>{t(`fleets.dialog.refused.${refusal}`, { name: boss?.name })}</InlineError>
        )}
        {failed && <InlineError>{t('fleets.dialog.saveFailed')}</InlineError>}
      </div>
    </Modal>
  );
}
