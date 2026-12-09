import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textActionClassName } from '@/components/ui';
import { SWATCH_TEXT_CLASS } from '@/components/ui/swatches';
import { cx } from '@/lib/cx';
import { Well } from '@/components/ui/Well';
import * as Icon from '@/components/ui/icons';
import { NoteUpdated, SystemNoteAnchor } from '@/features/travel/SystemNote';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import type { PanelSectionProps } from './types';

export const order = 21;

function Note({ systemId, name }: { systemId: number; name: string }) {
  const { t } = useTranslation();
  const note = useSystemNotes((s) => s.value[systemId]);
  const [open, setOpen] = useState(false);
  if (!note) return null;
  return (
    <Well className="flex gap-2 text-sm">
      <Icon.SystemNote
        aria-hidden
        className={cx(
          'mt-0.5 shrink-0',
          note.color ? SWATCH_TEXT_CLASS[note.color] : 'text-text-dim'
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-3 break-words whitespace-pre-line">{note.text}</p>
        <div className="flex items-center gap-2 text-xs text-text-dim">
          <NoteUpdated updatedAt={note.updatedAt} />
          <SystemNoteAnchor systemId={systemId} name={name} open={open} onOpenChange={setOpen}>
            <button
              type="button"
              aria-label={t('travel.note.edit')}
              className={textActionClassName()}
              onClick={() => setOpen(true)}
            >
              {t('travel.note.editShort')}
            </button>
          </SystemNoteAnchor>
        </div>
      </div>
    </Well>
  );
}

export default function SystemNoteSection({ system }: PanelSectionProps) {
  useHydratedStore(useSystemNotes);
  return <Note key={system.id} systemId={system.id} name={system.name} />;
}
