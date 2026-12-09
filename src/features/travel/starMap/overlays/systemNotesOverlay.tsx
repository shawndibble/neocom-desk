import { useMemo } from 'react';
import * as Icon from '@/components/ui/icons';
import { SWATCH_HEX } from '@/components/ui/swatches';
import { noteHeadline, useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useMapOverlay } from '../starMapContext';
import { markScale, TEXT_DIM } from '../canvasKit';
import { drawGlyph } from '../canvasGlyph';
import { GlyphSource } from '../GlyphSource';
import type { OverlayFrame } from './types';

export const order = 70;

const SIZE = 12;
const OFFSET = 21;
const LINE_MAX = 40;

export default function SystemNotesOverlay() {
  useHydratedStore(useSystemNotes);
  const notes = useSystemNotes((s) => s.value);
  const frame = useMemo<OverlayFrame | null>(() => {
    const focusNotes = new Map(
      Object.entries(notes).map(([id, note]) => [Number(id), noteHeadline(note.text, LINE_MAX)])
    );
    if (focusNotes.size === 0) return null;
    const marks = Object.entries(notes).map(
      ([id, note]) => [Number(id), note.color ? SWATCH_HEX[note.color] : TEXT_DIM] as const
    );
    return {
      id: 'system-notes',
      order,
      focusNotes,
      draw: (view) => {
        const { ctx, toScreen } = view;
        const k = markScale(view);
        for (const [id, fill] of marks) {
          const p = toScreen(id);
          if (p)
            drawGlyph(ctx, Icon.SystemNote, p.x - OFFSET * k, p.y - OFFSET * k, SIZE * k, fill);
        }
      },
    };
  }, [notes]);
  useMapOverlay(frame);
  return <GlyphSource icon={Icon.SystemNote} />;
}
