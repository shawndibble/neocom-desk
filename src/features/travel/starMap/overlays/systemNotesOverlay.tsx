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
    const entries = Object.entries(notes).map(([id, note]) => ({
      id: Number(id),
      headline: noteHeadline(note.text, LINE_MAX),
      fill: note.color ? SWATCH_HEX[note.color] : TEXT_DIM,
    }));
    if (entries.length === 0) return null;
    const focusNotes = new Map(entries.map((entry) => [entry.id, entry.headline]));
    return {
      id: 'system-notes',
      order,
      focusNotes,
      draw: (view) => {
        const { ctx, toScreen } = view;
        const k = markScale(view);
        for (const { id, fill } of entries) {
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
