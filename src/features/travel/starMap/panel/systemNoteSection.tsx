import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { NoteUpdated, SystemNoteAnchor } from '@/features/travel/SystemNote';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { linkRowClassName, panelListClassName } from './linkRow';
import type { PanelSectionProps } from './types';

export const order = 21;

function Note({ systemId, name }: { systemId: number; name: string }) {
  const { t } = useTranslation();
  const note = useSystemNotes((s) => s.value[systemId]);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1.5">
      {note && (
        <div className="space-y-0.5">
          <p className="line-clamp-3 text-sm break-words whitespace-pre-line">{note.text}</p>
          <p className="text-xs text-text-dim">
            <NoteUpdated updatedAt={note.updatedAt} />
          </p>
        </div>
      )}
      <div className={panelListClassName}>
        <SystemNoteAnchor
          systemId={systemId}
          name={name}
          open={open}
          onOpenChange={setOpen}
          className="flex"
        >
          <button
            type="button"
            className={cx(linkRowClassName, focusRingInsetClassName)}
            onClick={() => setOpen(true)}
          >
            <Icon.SystemNote aria-hidden className="text-text-dim" />
            <span className="flex-1 text-left">
              {t(note ? 'travel.note.edit' : 'travel.note.add')}
            </span>
          </button>
        </SystemNoteAnchor>
      </div>
    </div>
  );
}

export default function SystemNoteSection({ system }: PanelSectionProps) {
  useHydratedStore(useSystemNotes);
  return <Note key={system.id} systemId={system.id} name={system.name} />;
}
