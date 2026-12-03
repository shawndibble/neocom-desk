import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { EVE_SCOUT_CACHE_MS, loadTheraConnections } from '@/lib/eveScout';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { circlesPath, markScale } from '../canvasKit';
import { useMapOverlay, useStarMap } from '../starMapContext';
import { HOLE_COLOR } from './routeDrawing';
import type { OverlayFrame } from './types';

export const order = 65;

const RING = 8;

export default function HoleExitsOverlay() {
  const { t } = useTranslation();
  const { model } = useStarMap();
  const result = useWindowedLoad('thera', loadTheraConnections, EVE_SCOUT_CACHE_MS).data;
  const now = useTicker(MINUTE_MS);
  const frame = useMemo<OverlayFrame | null>(() => {
    if (result?.kind !== 'ok') return null;
    const notes = new Map<number, string>();
    for (const c of result.connections)
      if (c.expiresAt > now && model.byId.has(c.exitSystemId))
        notes.set(c.exitSystemId, t(`travel.thera.hub.${c.hub}`));
    if (notes.size === 0) return null;
    const ids = [...notes.keys()];
    return {
      id: 'hole-exits',
      order,
      labelIds: ids,
      labelGap: RING - 4,
      labelNotes: notes,
      draw: (view) => {
        const { ctx, toScreen } = view;
        ctx.strokeStyle = HOLE_COLOR;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        circlesPath(
          ctx,
          ids.flatMap((id) => toScreen(id) ?? []),
          RING * markScale(view)
        );
        ctx.stroke();
      },
    };
  }, [result, model, t, now]);
  useMapOverlay(frame);
  return null;
}
