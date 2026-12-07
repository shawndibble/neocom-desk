import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { indexSystemPositions, type JumpSystem } from '@/engine/route/jumpDrive';
import { jumpDriveReach } from '@/engine/route/jumpDriveReach';
import { docksBySystem } from '@/engine/route/docks';
import { chainHops, hopFigures } from '@/engine/route/jumpChain';
import { useJumpStart } from '@/features/route/useJumpStart';
import { useRouteJumpsEnabled } from '@/features/route/routeJumpSettings';
import { useDockPlaces } from '@/features/route/routeDocks';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSystemPositions } from '@/sde/loadMarketSde';
import { circlesPath, markScale, TEXT } from '../canvasKit';
import { JumpDriveChip } from '../jumpDrive/JumpDriveChip';
import { JumpPlan } from '../jumpDrive/JumpPlan';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { useJumpDriveSetup } from '../jumpDrive/useJumpDriveSetup';
import { NO_TRIP, useMapOverlay, useStarMap } from '../starMapContext';
import type { MapView, OverlayFrame } from './types';
import { drawChevrons, drawRoadCasing, drawRoadLine, JUMP_DASH, ROUTE_COLOR } from './routeDrawing';

export const order = 30;

const NO_LIT: ReadonlySet<number> = new Set();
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
  const { model, trip } = useStarMap();
  const { startId, originId, hops, setShipClass, setLit, undoHop, clear } = useJumpDriveRange();
  const { shipClass, dockHull, hullName, calibration, rangeLy, drive, failed, retry } =
    useJumpDriveSetup();
  const jumpStart = useJumpStart(originId !== null).start;
  const places = useDockPlaces(originId !== null);
  const positions = useKeyedLoad(originId === null ? null : 'positions', loadSystemPositions);
  const origin = originId === null ? null : (model.byId.get(originId) ?? null);

  const at = useMemo(
    () => (positions.status === 'ready' ? indexSystemPositions(positions.data) : null),
    [positions.status, positions.data]
  );

  const systems = useMemo((): readonly JumpSystem[] | null => {
    if (!at) return null;
    return model.systems.flatMap((s) => {
      const p = at.get(s.id);
      return p ? [{ id: s.id, ...p, security: s.security, regionId: s.regionId }] : [];
    });
  }, [at, model]);

  const reach = useMemo(
    () =>
      origin && systems && rangeLy !== null ? jumpDriveReach(systems, origin.id, rangeLy) : null,
    [origin, systems, rangeLy]
  );

  useEffect(() => {
    setLit(reach ?? NO_LIT);
  }, [reach, setLit]);

  const chain = useMemo(
    () => (startId !== null && at ? chainHops(startId, hops, at) : []),
    [startId, hops, at]
  );
  const figures = useMemo(
    () => (drive ? hopFigures(chain, drive, jumpStart ?? undefined) : []),
    [chain, drive, jumpStart]
  );
  const rows = figures.map((f) => ({
    key: f.to,
    from: model.byId.get(f.from)?.name ?? '',
    to: model.byId.get(f.to)?.name ?? '',
    distanceLy: f.distanceLy,
    fuel: drive?.hasFuel ? f.fuel : null,
    waitMinutes: f.waitMinutes,
    fatigueMinutes: f.fatigueMinutes,
  }));
  const sendable =
    drive?.hasFuel === true &&
    !!trip &&
    trip !== NO_TRIP &&
    rangeLy !== null &&
    chain.length === hops.length &&
    chain.every((hop) => hop.kind === 'jump' && hop.distanceLy <= rangeLy);
  const chainIds = useMemo(() => (startId === null ? [] : [startId, ...hops]), [startId, hops]);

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
      labelIds: chainIds,
      focusIds: new Set([origin.id, ...reach]),
      zoomLabelIds: reach,
      legend: [
        { color: ROUTE_COLOR, label: legendLabel, ring: true },
        ...(docked && docked.length > 0 ? [{ color: TEXT, label: dockLabel, ring: true }] : []),
      ],
      drawUnder: ({ ctx, toScreen }) => {
        const pts = chainIds.flatMap((id) => {
          const p = toScreen(id);
          return p ? [[p.x, p.y] as const] : [];
        });
        if (pts.length < 2) return;
        drawRoadCasing(ctx, pts);
        drawRoadLine(ctx, pts, ROUTE_COLOR, JUMP_DASH);
        drawChevrons(ctx, pts);
      },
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
  }, [origin, reach, docked, chainIds, legendLabel, dockLabel]);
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
    >
      {chain.length > 0 && (
        <JumpPlan
          rows={rows}
          canSend={sendable}
          onUndo={undoHop}
          onSend={() => {
            if (!sendable || startId === null || !trip) return;
            void useRouteJumpsEnabled.getState().setValue(true);
            trip.setJumpPlan(startId, hops);
            clear();
          }}
        />
      )}
    </JumpDriveChip>
  );
}
