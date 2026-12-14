import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, TextArea } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { StandingTag } from '@/features/character/StandingTag';
import { setPilotRecord, useFleetPilots } from '../fleetStore';
import type { PilotTarget } from './PilotDialogs';
import { useStandings } from './useOpData';

export function StandingNote({ pilot, onClose }: { pilot: PilotTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const standing = useStandings([pilot.characterId])?.get(pilot.characterId);
  const records = useFleetPilots();
  const saved = records?.get(pilot.characterId)?.note ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const note = draft ?? saved;
  return (
    <div className="space-y-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        {standing ? (
          <>
            <StandingTag standing={standing} />
            <span>{t('fleets.signups.note.standing', { value: standing.standing })}</span>
          </>
        ) : (
          <span className="text-text-dim">{t('fleets.signups.note.noStanding')}</span>
        )}
      </p>
      <Fields variant="stacked">
        <Field label={t('fleets.signups.note.label')} htmlFor="fleet-pilot-note">
          <TextArea
            id="fleet-pilot-note"
            rows={4}
            value={note}
            onChange={(event) => setDraft(event.target.value)}
          />
        </Field>
      </Fields>
      <p className="text-xs text-text-dim">{t('fleets.signups.note.hint')}</p>
      <DialogFooter>
        <Button onClick={onClose}>{t('fleets.op.cancel')}</Button>
        <Button
          variant="primary"
          disabled={records === undefined}
          onClick={() =>
            void setPilotRecord(pilot.characterId, { note: note.trim() }).then(onClose)
          }
        >
          {t('fleets.op.save')}
        </Button>
      </DialogFooter>
    </div>
  );
}
