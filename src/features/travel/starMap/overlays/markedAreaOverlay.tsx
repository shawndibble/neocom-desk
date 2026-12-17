import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AREA_COLOR, strokeRings } from '../canvasKit';
import { useMarkedArea } from '../area/useMarkedArea';
import { useMapOverlay } from '../starMapContext';
import { useStarMapModel } from '../useStarMapModel';
import type { OverlayFrame } from './types';

export const order = 35;

const AREA_RADIUS = 7;
const CENTRE_RADIUS = 10;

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
        strokeRings(view, ids, AREA_RADIUS);
        view.ctx.lineWidth = 2.5;
        strokeRings(view, [area.centre.id], CENTRE_RADIUS);
      },
    };
  }, [area, label]);
  useMapOverlay(frame);
  return null;
}
