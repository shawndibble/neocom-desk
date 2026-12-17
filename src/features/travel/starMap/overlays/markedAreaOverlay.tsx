import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AREA_COLOR, circlesPath, markScale } from '../canvasKit';
import { useMarkedArea } from '../area/useMarkedArea';
import { useMapOverlay } from '../starMapContext';
import { useStarMapModel } from '../useStarMapModel';
import type { MapView, OverlayFrame } from './types';

export const order = 35;

const AREA_RADIUS = 7;
const CENTRE_RADIUS = 10;
const CULL_PX = 20;

function rings(view: MapView, ids: Iterable<number>, radius: number) {
  const { ctx, size } = view;
  const inView = [...ids].flatMap((id) => {
    const p = view.toScreen(id);
    if (!p || p.x < -CULL_PX || p.y < -CULL_PX) return [];
    return p.x > size.width + CULL_PX || p.y > size.height + CULL_PX ? [] : [p];
  });
  ctx.beginPath();
  circlesPath(ctx, inView, radius * markScale(view));
  ctx.stroke();
}

export default function MarkedAreaOverlay() {
  const { t } = useTranslation();
  const full = useStarMapModel();
  const area = useMarkedArea(full.status === 'ready' ? full.data : null);
  const label = t('travel.starMap.area.legend');
  const frame = useMemo((): OverlayFrame | null => {
    if (!area) return null;
    const ids = new Set(area.systems.keys());
    return {
      id: 'markedArea',
      order,
      labelIds: [area.centre.id],
      focusIds: ids,
      zoomLabelIds: ids,
      fitIds: [...ids],
      legend: [{ color: AREA_COLOR, label, ring: true }],
      draw: (view) => {
        view.ctx.strokeStyle = AREA_COLOR;
        view.ctx.lineWidth = 1.5;
        rings(view, ids, AREA_RADIUS);
        view.ctx.lineWidth = 2.5;
        rings(view, [area.centre.id], CENTRE_RADIUS);
      },
    };
  }, [area, label]);
  useMapOverlay(frame);
  return null;
}
