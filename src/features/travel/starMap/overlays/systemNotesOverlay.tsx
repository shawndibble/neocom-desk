import { useMemo } from 'react';
import { noteHeadline, useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useMapOverlay } from '../starMapContext';
import { markScale, TEXT_DIM } from '../canvasKit';
import type { OverlayFrame } from './types';

export const order = 70;

const SIDE = 5;
const OFFSET = 11;
const LINE_MAX = 40;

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
        const side = SIDE * k;
        ctx.strokeStyle = TEXT_DIM;
        ctx.lineWidth = 1.5;
        for (const id of ids) {
          const p = toScreen(id);
          if (p) ctx.strokeRect(p.x - OFFSET * k, p.y - OFFSET * k, side, side);
        }
      },
    };
  }, [notes]);
  useMapOverlay(frame);
  return null;
}
