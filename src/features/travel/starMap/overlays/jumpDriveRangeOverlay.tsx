import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { indexSystemPositions, type JumpSystem } from '@/engine/route/jumpDrive';
import { jumpDriveReach } from '@/engine/route/jumpDriveReach';
import { docksBySystem } from '@/engine/route/docks';
import { useDockPlaces } from '@/features/route/routeDocks';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSystemPositions } from '@/sde/loadMarketSde';
import { circlesPath, markScale, TEXT } from '../canvasKit';
import { JumpDriveChip } from '../jumpDrive/JumpDriveChip';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { useJumpDriveSetup } from '../jumpDrive/useJumpDriveSetup';
import { useMapOverlay, useStarMap } from '../starMapContext';
import type { MapView, OverlayFrame } from './types';
import { ROUTE_COLOR } from './routeDrawing';

export const order = 30;

const LIT_RADIUS = 6;
const DOCK_RADIUS = 9;
const ORIGIN_RADIUS = 9;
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

export default function JumpDriveRangeOverlay() {
  const { t } = useTranslation();
  const { model } = useStarMap();
  const { originId, setShipClass, clear } = useJumpDriveRange();
  const { shipClass, dockHull, hullName, calibration, rangeLy, failed, retry } =
    useJumpDriveSetup();
  const places = useDockPlaces(originId !== null);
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

  const reach = useMemo(
    () =>
      origin && systems && rangeLy !== null ? jumpDriveReach(systems, origin.id, rangeLy) : null,
    [origin, systems, rangeLy]
  );

  const docked = useMemo(() => {
    if (!reach || places.status !== 'ready') return null;
    const docks = docksBySystem(places.data.places, dockHull);
    return [...reach].filter((id) => docks.has(id));
  }, [reach, places.status, places.data, dockHull]);

  const legendLabel = t('travel.starMap.jumpDrive.inRange');
  const dockLabel = t('travel.starMap.jumpDrive.dock');
  const frame = useMemo((): OverlayFrame | null => {
    if (!origin || !reach) return null;
    return {
      id: 'jumpDriveRange',
      order,
      labelIds: [origin.id],
      focusIds: new Set([origin.id, ...reach]),
      zoomLabelIds: reach,
      legend: [
        { color: ROUTE_COLOR, label: legendLabel, ring: true },
        ...(docked && docked.length > 0 ? [{ color: TEXT, label: dockLabel, ring: true }] : []),
      ],
      draw: (view) => {
        view.ctx.strokeStyle = ROUTE_COLOR;
        view.ctx.lineWidth = 1.5;
        rings(view, reach, LIT_RADIUS);
        if (docked) {
          view.ctx.strokeStyle = TEXT;
          view.ctx.lineWidth = 1;
          rings(view, docked, DOCK_RADIUS);
          view.ctx.strokeStyle = ROUTE_COLOR;
        }
        view.ctx.lineWidth = 2.5;
        rings(view, [origin.id], ORIGIN_RADIUS);
      },
    };
  }, [origin, reach, docked, legendLabel, dockLabel]);
  useMapOverlay(frame);

  if (!origin) return null;
  return (
    <JumpDriveChip
      originName={origin.name}
      shipClass={shipClass}
      hullName={hullName}
      onShipClass={setShipClass}
      calibration={calibration}
      rangeLy={rangeLy}
      count={reach?.size ?? null}
      failed={positions.status === 'failed' || failed}
      onRetry={() => {
        if (positions.status === 'failed') positions.retry();
        if (failed) retry();
      }}
      onClear={clear}
    />
  );
}
