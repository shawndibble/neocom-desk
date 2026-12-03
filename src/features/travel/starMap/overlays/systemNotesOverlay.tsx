import { useMemo } from 'react';
import * as Icon from '@/components/ui/icons';
import { noteHeadline, useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useMapOverlay } from '../starMapContext';
import { drawGlyph, glyphPath, markScale, TEXT_DIM } from '../canvasKit';
import type { OverlayFrame } from './types';

export const order = 70;

const SIZE = 12;
const OFFSET = 16;
const LINE_MAX = 40;

let notePath: Path2D | null = null;

export default function SystemNotesOverlay() {
  useHydratedStore(useSystemNotes);
  const notes = useSystemNotes((s) => s.value);
  const frame = useMemo<OverlayFrame | null>(() => {
    const focusNotes = new Map(
      Object.entries(notes).map(([id, note]) => [Number(id), noteHeadline(note.text, LINE_MAX)])
    );
    if (focusNotes.size === 0) return null;
    const ids = [...focusNotes.keys()];
    return {
      id: 'system-notes',
      order,
      focusNotes,
      draw: (view) => {
        const { ctx, toScreen } = view;
        const k = markScale(view);
        if (!notePath) return;
        for (const id of ids) {
          const p = toScreen(id);
          if (p) drawGlyph(ctx, notePath, p.x - OFFSET * k, p.y - OFFSET * k, SIZE * k, TEXT_DIM);
        }
      },
    };
  }, [notes]);
  useMapOverlay(frame);
  return (
    <span
      hidden
      ref={(host) => {
        if (host) notePath ??= glyphPath(host);
      }}
    >
      <Icon.SystemNote />
    </span>
  );
}
