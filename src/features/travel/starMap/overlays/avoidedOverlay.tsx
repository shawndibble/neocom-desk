import { useMemo } from 'react';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import { useMapOverlay } from '../starMapContext';
import { DANGER_COLOR } from './routeDrawing';
import type { OverlayFrame } from './types';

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
            order: 60,
            draw: ({ ctx, toScreen }) => {
              ctx.strokeStyle = DANGER_COLOR;
              ctx.lineWidth = 2;
              ctx.beginPath();
              for (const id of avoided) {
                const p = toScreen(id);
                if (!p) continue;
                ctx.moveTo(p.x + RING, p.y);
                ctx.arc(p.x, p.y, RING, 0, Math.PI * 2);
                ctx.moveTo(p.x - SLASH, p.y + SLASH);
                ctx.lineTo(p.x + SLASH, p.y - SLASH);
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
