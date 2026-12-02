import { useMemo } from 'react';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import { useMapOverlay } from '../starMapContext';
import { circlesPath, DANGER_COLOR, markScale } from '../canvasKit';
import type { OverlayFrame } from './types';

export const order = 60;

const RING = 7;
const SLASH = 5;

export default function AvoidedOverlay() {
  const avoided = useAvoidedSystems((s) => s.value);
  const enabled = useAvoidedSystemsEnabled((s) => s.value);
  const frame = useMemo<OverlayFrame | null>(
    () =>
      enabled && avoided.length > 0
        ? {
            id: 'avoided',
            order,
            draw: (view) => {
              const { ctx, toScreen } = view;
              const k = markScale(view);
              ctx.strokeStyle = DANGER_COLOR;
              ctx.lineWidth = 2;
              const pts = avoided.flatMap((id) => toScreen(id) ?? []);
              ctx.beginPath();
              circlesPath(ctx, pts, RING * k);
              for (const p of pts) {
                ctx.moveTo(p.x - SLASH * k, p.y + SLASH * k);
                ctx.lineTo(p.x + SLASH * k, p.y - SLASH * k);
              }
              ctx.stroke();
            },
          }
        : null,
    [avoided, enabled]
  );
  useMapOverlay(frame);
  return null;
}
