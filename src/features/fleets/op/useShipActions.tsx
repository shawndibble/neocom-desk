import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { attendanceRows } from '@/engine/fleets/opView';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { leaveWaitlist, removeSignUp } from '../fleetStore';
import { FleetShipDialog } from '../FleetShipDialog';

export const isFull = (op: FleetOp) =>
  op.signUps.filter((s) => s.answer === 'coming').length >= op.pilotLimit;

export function useShipActions(
  op: FleetOp,
  mine: ReadonlySet<number>,
  { quiet = false }: { quiet?: boolean } = {}
) {
  const { t } = useTranslation();
  const active = useActiveCharacter((s) => s.activeCharacterId);
  const [mode, setMode] = useState<'signup' | 'waitlist' | null>(null);
  const [warning, setWarning] = useState(false);
  const state = opState(op);
  const signUp =
    op.signUps.find((s) => s.characterId === active) ??
    op.signUps.find((s) => mine.has(s.characterId));
  const waiting = op.waiting.find((w) => mine.has(w.characterId));
  const inFleet = attendanceRows(op).some((row) => row.inFleet && mine.has(row.characterId));
  const canSignUp =
    op.takesSignUps && (state === 'planned' || (state === 'live' && signUp !== undefined));
  const canXUp = state === 'live' && op.hasWaitlist && !inFleet;

  const primary = (
    <>
      {canXUp && (
        <Button variant={quiet ? undefined : 'primary'} onClick={() => setMode('waitlist')}>
          {t(waiting ? 'fleets.op.you.changeXUp' : 'fleets.op.you.xUp')}
        </Button>
      )}
      {canSignUp && (
        <Button
          variant={quiet || signUp || canXUp ? undefined : 'primary'}
          onClick={() => (!signUp && isFull(op) ? setWarning(true) : setMode('signup'))}
        >
          {t(signUp ? 'fleets.op.you.changeSignUp' : 'fleets.op.you.signUp')}
        </Button>
      )}
    </>
  );
  const withdraw = (
    <>
      {waiting && state === 'live' && (
        <Button onClick={() => void leaveWaitlist(op.id, waiting.characterId)}>
          {t('fleets.op.you.leaveWaitlist')}
        </Button>
      )}
      {signUp && state === 'planned' && (
        <Button onClick={() => void removeSignUp(op.id, signUp.characterId)}>
          {t('fleets.op.you.withdraw')}
        </Button>
      )}
    </>
  );
  const dialog = (
    <>
      <FleetShipDialog
        open={mode !== null}
        onClose={() => setMode(null)}
        op={op}
        mode={mode ?? 'signup'}
      />
      <ConfirmDialog
        open={warning}
        title={t('fleets.op.you.fullTitle')}
        body={t(op.hasWaitlist ? 'fleets.op.you.full' : 'fleets.op.you.fullNoWaitlist', {
          limit: op.pilotLimit,
        })}
        actionLabel={t('fleets.op.you.signUpAnyway')}
        cancelLabel={t('fleets.op.cancel')}
        danger={false}
        onConfirm={async () => setMode('signup')}
        onClose={() => setWarning(false)}
      />
    </>
  );
  return { primary, withdraw, dialog, canSignUp, canXUp, signUp, waiting };
}
