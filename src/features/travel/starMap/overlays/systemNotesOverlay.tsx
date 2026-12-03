import { useMemo } from 'react';
import { noteFirstLine, useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useMapOverlay } from '../starMapContext';
import { fillSquares, markScale, TEXT_DIM } from '../canvasKit';
import type { OverlayFrame } from './types';

export const order = 70;

const MARK = 2.5;
const OFFSET = 7;
const LINE_MAX = 40;

const clip = (line: string) => (line.length > LINE_MAX ? `${line.slice(0, LINE_MAX - 1)}…` : line);

export default function SystemNotesOverlay() {
  useHydratedStore(useSystemNotes);
  const notes = useSystemNotes((s) => s.value);
  const frame = useMemo<OverlayFrame | null>(() => {
    const hoverNotes = new Map(
      Object.entries(notes).map(([id, note]) => [Number(id), clip(noteFirstLine(note.text))])
    );
    if (hoverNotes.size === 0) return null;
    const ids = [...hoverNotes.keys()];
    return {
      id: 'system-notes',
      order,
      hoverNotes,
      draw: (view) => {
        const { ctx, toScreen } = view;
        const k = markScale(view);
        ctx.fillStyle = TEXT_DIM;
        fillSquares(
          ctx,
          ids.flatMap((id) => {
            const p = toScreen(id);
            return p ? [{ x: p.x - OFFSET * k, y: p.y - OFFSET * k }] : [];
          }),
          MARK * k
        );
      },
    };
  }, [notes]);
  useMapOverlay(frame);
  return null;
}
