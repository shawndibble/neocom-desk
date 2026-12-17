import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AreaChip } from '../area/AreaChip';
import { useAreaParams, useMarkedArea } from '../area/useMarkedArea';
import { AREA_COLOR, MAP_BG, mapFont, markScale, TEXT } from '../canvasKit';
import { useMapOverlay } from '../starMapContext';
import { useStarMapModel } from '../useStarMapModel';
import type { MapView, OverlayFrame } from './types';

export const order = 35;

const BADGE_RADIUS = 8;
const CENTRE_GAP = 3;
const TEXT_PAD = 3;
const CULL_PX = 30;

function drawBadges(view: MapView, ids: Iterable<number>, centreId: number) {
  const { ctx, size } = view;
  const scale = markScale(view);
  ctx.font = mapFont('600 10px');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const id of ids) {
    const p = view.toScreen(id);
    if (!p || p.x < -CULL_PX || p.y < -CULL_PX) continue;
    if (p.x > size.width + CULL_PX || p.y > size.height + CULL_PX) continue;
    const fig = view.figureOf(id);
    const textR = fig ? ctx.measureText(fig.text).width / 2 + TEXT_PAD : 0;
    const r = Math.max(BADGE_RADIUS * scale, textR);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = MAP_BG;
    ctx.fill();
    ctx.strokeStyle = AREA_COLOR;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (id === centreId) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + CENTRE_GAP * scale, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (fig) {
      ctx.fillStyle = fig.color ?? view.dotOf(id)?.fill ?? TEXT;
      ctx.fillText(fig.text, p.x, p.y + 0.5);
    }
  }
}

export default function MarkedAreaOverlay() {
  const { t } = useTranslation();
  const full = useStarMapModel();
  const area = useMarkedArea(full.status === 'ready' ? full.data : null);
  const { setRadius, clear } = useAreaParams();
  const label = t('travel.starMap.area.legend');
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
  if (!area) return null;
  return (
    <AreaChip
      centreName={area.centre.name}
      count={area.systems.size}
      radius={area.radius}
      onRadius={setRadius}
      onClear={clear}
    />
  );
}
