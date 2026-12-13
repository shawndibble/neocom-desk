import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { attendanceRows } from '@/engine/fleets/opView';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { leaveWaitlist, removeSignUp } from '../fleetStore';
import { FleetShipDialog } from '../FleetShipDialog';

export function useShipActions(op: FleetOp, mine: ReadonlySet<number>) {
  const { t } = useTranslation();
  const active = useActiveCharacter((s) => s.activeCharacterId);
  const [mode, setMode] = useState<'signup' | 'waitlist' | null>(null);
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
        <Button variant="primary" onClick={() => setMode('waitlist')}>
          {t(waiting ? 'fleets.op.you.changeXUp' : 'fleets.op.you.xUp')}
        </Button>
      )}
      {canSignUp && (
        <Button
          variant={signUp || canXUp ? undefined : 'primary'}
          onClick={() => setMode('signup')}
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
    <FleetShipDialog
      open={mode !== null}
      onClose={() => setMode(null)}
      op={op}
      mode={mode ?? 'signup'}
    />
  );
  return { primary, withdraw, dialog, canSignUp, canXUp, signUp, waiting };
}
