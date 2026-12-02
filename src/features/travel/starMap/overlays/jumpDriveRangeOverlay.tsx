import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { indexSystemPositions, type JumpSystem } from '@/engine/route/jumpDrive';
import {
  JUMP_DRIVE_CLASSES,
  jumpDriveClassRangeLy,
  jumpDriveReach,
} from '@/engine/route/jumpDriveReach';
import { useRouteShipMass } from '@/features/route/routeShip';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSystemPositions } from '@/sde/loadMarketSde';
import { JumpDriveChip } from '../jumpDrive/JumpDriveChip';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { useMapOverlay, useStarMap } from '../starMapContext';
import type { MapView, OverlayFrame } from './types';
import { ROUTE_COLOR } from './routeDrawing';

const LIT_RADIUS = 6;
const ORIGIN_RADIUS = 9;
const CULL_PX = 20;

function rings(view: MapView, ids: Iterable<number>, radius: number) {
  const { ctx, size } = view;
  ctx.beginPath();
  for (const id of ids) {
    const p = view.toScreen(id);
    if (!p || p.x < -CULL_PX || p.y < -CULL_PX) continue;
    if (p.x > size.width + CULL_PX || p.y > size.height + CULL_PX) continue;
    ctx.moveTo(p.x + radius, p.y);
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  }
  ctx.stroke();
}

export default function JumpDriveRangeOverlay() {
  const { t } = useTranslation();
  const { model } = useStarMap();
  const { originId, shipClass, setShipClass, clear } = useJumpDriveRange();
  const { hulls } = useRouteShipMass();
  const positions = useKeyedLoad(originId === null ? null : 'positions', loadSystemPositions);
  const origin = originId === null ? null : (model.byId.get(originId) ?? null);

  const systems = useMemo((): readonly JumpSystem[] | null => {
    if (positions.status !== 'ready') return null;
    const at = indexSystemPositions(positions.data);
    return model.systems.flatMap((s) => {
      const p = at.get(s.id);
      return p ? [{ id: s.id, ...p, security: s.security, regionId: s.regionId }] : [];
    });
  }, [positions.status, positions.data, model]);

  const rangeLy = useMemo(
    () =>
      jumpDriveClassRangeLy(
        JUMP_DRIVE_CLASSES.find((c) => c.id === shipClass)!,
        hulls
      ),
    [shipClass, hulls]
  );

  const reach = useMemo(
    () =>
      origin && systems && rangeLy !== null ? jumpDriveReach(systems, origin.id, rangeLy) : null,
    [origin, systems, rangeLy]
  );

  const legendLabel = t('travel.starMap.jumpDrive.inRange');
  const frame = useMemo((): OverlayFrame | null => {
    if (!origin || !reach) return null;
    return {
      id: 'jumpDriveRange',
      order: 30,
      labelIds: [origin.id],
      focusIds: new Set([origin.id, ...reach]),
      legend: [{ color: ROUTE_COLOR, label: legendLabel, ring: true }],
      draw: (view) => {
        view.ctx.strokeStyle = ROUTE_COLOR;
        view.ctx.lineWidth = 1.5;
        rings(view, reach, LIT_RADIUS);
        view.ctx.lineWidth = 2.5;
        rings(view, [origin.id], ORIGIN_RADIUS);
      },
    };
  }, [origin, reach, legendLabel]);
  useMapOverlay(frame);

  if (!origin) return null;
  return (
    <JumpDriveChip
      originName={origin.name}
      shipClass={shipClass}
      onShipClass={setShipClass}
      rangeLy={rangeLy}
      count={reach?.size ?? null}
      failed={positions.status === 'failed'}
      onRetry={positions.retry}
      onClear={clear}
    />
  );
}
