import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useMarkedArea } from '../area/useMarkedArea';
import {
  AREA_COLOR,
  BADGE_RADIUS,
  badgeFont,
  badgeRadius,
  drawBadge,
  markScale,
  TEXT,
} from '../canvasKit';
import { useMapOverlay } from '../starMapContext';
import { useStarMapModel } from '../useStarMapModel';
import type { MapView, OverlayFrame } from './types';

export const order = 35;

const CENTRE_GAP = 3;
const CULL_PX = 30;

function drawBadges(view: MapView, ids: Iterable<number>, centreId: number) {
  const { ctx, size } = view;
  const scale = markScale(view);
  ctx.font = badgeFont();
  for (const id of ids) {
    const p = view.toScreen(id);
    if (!p || p.x < -CULL_PX || p.y < -CULL_PX) continue;
    if (p.x > size.width + CULL_PX || p.y > size.height + CULL_PX) continue;
    const fig = view.badgeOf(id);
    const r = badgeRadius(ctx, fig?.text ?? null, scale);
    const color = fig?.color ?? view.dotOf(id)?.fill ?? TEXT;
    drawBadge(ctx, p.x, p.y, r, AREA_COLOR, fig ? { text: fig.text, color } : null);
    if (id === centreId) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + CENTRE_GAP * scale, 0, Math.PI * 2);
      ctx.strokeStyle = AREA_COLOR;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
}

export default function MarkedAreaOverlay() {
  const { t } = useTranslation();
  const full = useStarMapModel();
  const area = useMarkedArea(full.status === 'ready' ? full.data : null);
  const label = area
    ? t('travel.starMap.area.legend', {
        radius: t('travel.starMap.area.radiusValue', { count: area.radius }),
        system: area.centre.name,
      })
    : '';
  const frame = useMemo((): OverlayFrame | null => {
    if (!area) return null;
    const ids = new Set(area.systems.keys());
    return {
      id: 'markedArea',
      order,
      labelIds: [...ids],
      labelGap: BADGE_RADIUS - 2,
      focusIds: ids,
      zoomLabelIds: ids,
      fitIds: [...ids],
      figureInDotIds: ids,
      legend: [{ color: AREA_COLOR, label, ring: true }],
      draw: (view) => drawBadges(view, ids, area.centre.id),
    };
  }, [area, label]);
  useMapOverlay(frame);
  return null;
}
