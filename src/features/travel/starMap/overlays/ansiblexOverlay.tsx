import { useMemo } from 'react';
import { useAnsiblexGates } from '@/features/route/ansiblexGates';
import { useMapOverlay } from '../starMapContext';
import { ROUTE_COLOR } from './routeDrawing';
import type { OverlayFrame } from './types';

export const order = 20;

export default function AnsiblexOverlay() {
  const gates = useAnsiblexGates();
  const frame = useMemo<OverlayFrame | null>(
    () =>
      gates && gates.length > 0
        ? {
            id: 'ansiblex',
            order,
            drawUnder: ({ ctx, toScreen }) => {
              ctx.strokeStyle = ROUTE_COLOR;
              ctx.lineWidth = 1.5;
              ctx.setLineDash([5, 4]);
              ctx.beginPath();
              for (const g of gates) {
                const a = toScreen(g.fromId);
                const b = toScreen(g.toId);
                if (!a || !b) continue;
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
              }
              ctx.stroke();
            },
          }
        : null,
    [gates]
  );
  useMapOverlay(frame);
  return null;
}
