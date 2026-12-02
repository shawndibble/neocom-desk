import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { COUNT_ANCHORS } from '@/engine/starMap/countScale';
import { useGateKills } from '../gateKills/useGateKills';
import { useMapOverlay, useStarMap } from '../starMapContext';
import { MAP_BG, mapFont } from '../starMapRender';
import type { OverlayFrame } from './types';

const MARK_OFFSET = 9;
const MARK_SIZE = 7;

function drawGateKillsMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const gx = x + MARK_OFFSET;
  const gy = y - MARK_OFFSET;
  ctx.fillStyle = COUNT_ANCHORS.yellow;
  ctx.strokeStyle = MAP_BG;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gx, gy - MARK_SIZE);
  ctx.lineTo(gx + MARK_SIZE, gy + 5);
  ctx.lineTo(gx - MARK_SIZE, gy + 5);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = MAP_BG;
  ctx.font = mapFont('bold 9px');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('!', gx, gy + 4);
}

export default function GateKillsOverlay() {
  const { t } = useTranslation();
  const { model, selectedId, trip } = useStarMap();
  const state = trip?.state;
  const rows = state?.kind === 'route' ? (state.trip?.rows ?? null) : null;
  const tripIds = useMemo(() => (rows ?? []).map((r) => r.systemId), [rows]);
  const selectedIds = useMemo(() => (selectedId === null ? [] : [selectedId]), [selectedId]);
  const onTrip = useGateKills(tripIds, model);
  const selected = useGateKills(selectedIds, model);

  const legendLabel = t('travel.starMap.gateKills.title');
  const frame = useMemo<OverlayFrame | null>(() => {
    const marked = [...new Map([...(selected ?? []), ...(onTrip ?? [])])].flatMap(([id, gates]) =>
      gates && gates.length > 0 && model.byId.has(id) ? [id] : []
    );
    if (marked.length === 0) return null;
    return {
      id: 'gateKills',
      order: 60,
      labelIds: marked,
      legend: [{ color: COUNT_ANCHORS.yellow, label: legendLabel, warn: true }],
      draw: ({ ctx, toScreen }) => {
        for (const id of marked) {
          const p = toScreen(id);
          if (p) drawGateKillsMark(ctx, p.x, p.y);
        }
      },
    };
  }, [onTrip, selected, model, legendLabel]);

  useMapOverlay(frame);
  return null;
}
