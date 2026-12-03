import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SystemNoteAnchor } from '@/features/travel/SystemNote';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import type { PanelSectionProps } from './types';

export const order = 21;

function Note({ systemId, name }: { systemId: number; name: string }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const note = useSystemNotes((s) => s.value[systemId]);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1">
      {note && (
        <>
          <p className="line-clamp-3 text-sm break-words whitespace-pre-line">{note.text}</p>
          <p className="text-xs text-text-dim">
            {t('travel.note.updated', {
              date: formatDateOnly(new Date(note.updatedAt), timeZone),
            })}
          </p>
        </>
      )}
      <SystemNoteAnchor systemId={systemId} name={name} open={open} onOpenChange={setOpen}>
        <Button size="sm" onClick={() => setOpen(true)}>
          {t(note ? 'travel.note.edit' : 'travel.note.add')}
        </Button>
      </SystemNoteAnchor>
    </div>
  );
}

export default function SystemNoteSection({ system }: PanelSectionProps) {
  useHydratedStore(useSystemNotes);
  return <Note key={system.id} systemId={system.id} name={system.name} />;
}
