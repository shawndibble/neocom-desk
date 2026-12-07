import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { TRAVEL_TABS } from '@/app/pageTabs';
import type { StarMapModel } from '@/engine/starMap/model';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import { tabPath } from '@/lib/pageTabs';
import { LinkedKillsMapLine } from '../../LinkedKills';
import type { RouteSafetyLeg } from '../../useRouteSafety';
import { useRouteDocks } from '@/features/route/routeDocks';
import { circlesPath, markScale, TEXT } from '../canvasKit';
import { FOLLOW_FRAME_ID } from '../follow/Follow';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { useMapOverlay, useStarMap } from '../starMapContext';
import {
  drawChevrons,
  drawRoadCasing,
  drawRoadLine,
  drawStopDisc,
  HOLE_COLOR,
  JUMP_DASH,
  ROUTE_COLOR,
  STOP_LABEL_GAP,
} from './routeDrawing';
import {
  stopDiscs,
  tripSegments,
  type SegmentKind,
  type TripSegment,
  type StopDisc,
} from './tripSegments';
import type { OverlayFrame } from './types';

export const order = 50;

const DOCK_RADIUS = 9;

const DASH: Record<SegmentKind, readonly number[]> = {
  gate: [],
  hole: [6, 5],
  bridge: [8, 6],
  jump: JUMP_DASH,
};

interface Plan {
  discs: StopDisc[];
  segments: TripSegment[];
  fitIds: number[];
  landingIds: number[];
  routeIds: number[];
}

function planTrip(
  model: StarMapModel,
  fromId: number | null,
  stops: readonly number[],
  legs: readonly RouteSafetyLeg[] | null,
  start: string
): Plan {
  const onMap = (id: number) => model.byId.has(id);
  const discs = stopDiscs(fromId, stops, legs, start).filter((d) => onMap(d.systemId));
  const segments = tripSegments(legs?.map((leg) => leg.rows ?? []) ?? [], onMap);
  const routeIds = [...new Set(segments.flatMap((s) => s.ids))];
  return {
    discs,
    segments,
    fitIds: routeIds.length > 1 ? routeIds : discs.map((d) => d.systemId),
    routeIds,
    landingIds: (legs ?? []).flatMap((leg) =>
      (leg.rows ?? []).flatMap((row) =>
        row.entry?.kind === 'jump' && onMap(row.systemId) ? [row.systemId] : []
      )
    ),
  };
}

function useLandingDocks(landingIds: readonly number[] | null): OverlayFrame | null {
  const { t } = useTranslation();
  const on = landingIds !== null && landingIds.length > 0;
  const { bySystem } = useRouteDocks(on);
  const docked = useMemo(
    () => (on && bySystem ? landingIds.filter((id) => bySystem.has(id)) : []),
    [on, bySystem, landingIds]
  );
  const label = t('travel.starMap.trip.landingDock');
  return useMemo((): OverlayFrame | null => {
    if (docked.length === 0) return null;
    return {
      id: 'tripLandingDocks',
      order,
      legend: [{ color: TEXT, label, ring: true }],
      draw: (view) => {
        const points = docked.flatMap((id) => {
          const p = view.toScreen(id);
          return p ? [p] : [];
        });
        view.ctx.strokeStyle = TEXT;
        view.ctx.lineWidth = 1;
        view.ctx.beginPath();
        circlesPath(view.ctx, points, DOCK_RADIUS * markScale(view));
        view.ctx.stroke();
      },
    };
  }, [docked, label]);
}

export default function TripOverlay() {
  const { t } = useTranslation();
  const location = useLocation();
  const { model, trip, overlays } = useStarMap();
  const rangeOn = useJumpDriveRange((s) => s.originId !== null);
  const legs = trip?.legs ?? null;
  const jumps = trip?.jumps ?? null;
  const start = t('travel.starMap.trip.start');

  const fromId = trip?.fromId ?? null;
  const stops = trip?.stops;
  const plan = useMemo(
    () => (stops && stops.length > 0 ? planTrip(model, fromId, stops, legs, start) : null),
    [model, fromId, stops, legs, start]
  );

  const frame = useMemo<OverlayFrame | null>(() => {
    if (!plan) return null;
    return {
      id: 'trip',
      order,
      labelIds: plan.discs.map((d) => d.systemId),
      labelGap: STOP_LABEL_GAP,
      fitIds: plan.fitIds,
      drawUnder: ({ ctx, toScreen }) => {
        const lines = plan.segments.map((s) => ({
          kind: s.kind,
          pts: s.ids.flatMap((id) => {
            const p = toScreen(id);
            return p ? [[p.x, p.y] as const] : [];
          }),
        }));
        for (const { pts } of lines) drawRoadCasing(ctx, pts);
        for (const { kind, pts } of lines)
          drawRoadLine(ctx, pts, kind === 'hole' ? HOLE_COLOR : ROUTE_COLOR, DASH[kind]);
        for (const { pts } of lines) drawChevrons(ctx, pts);
      },
      draw: (view) => {
        const k = markScale(view);
        for (const d of plan.discs) {
          const p = view.toScreen(d.systemId);
          if (p) drawStopDisc(view.ctx, p.x, p.y, d.label, k);
        }
      },
    };
  }, [plan]);
  useMapOverlay(frame);
  useMapOverlay(useLandingDocks(plan?.landingIds ?? null));

  const following = overlays.some((o) => o.id === FOLLOW_FRAME_ID);
  if (rangeOn || following || model.regionView || !plan || plan.discs.length < 2) return null;
  const names = plan.discs.map((d) => model.byId.get(d.systemId)!.name);
  const full = names.join(' → ');
  const short = names.length > 2 ? `${names[0]} → … → ${names.at(-1)}` : full;
  return (
    <div className="absolute top-2 left-2 max-w-[calc(100%-7.5rem)] space-y-0.5 rounded-xs border border-line bg-panel/90 px-2 py-1.5 text-xs sm:px-2.5 sm:text-sm md:max-w-[calc(100%-1rem)]">
      <div className="flex items-center gap-x-1.5 whitespace-nowrap sm:gap-x-2">
        <span className="min-w-0 truncate font-semibold">
          <span className="sr-only">{full}</span>
          <span aria-hidden className="sm:hidden">
            {short}
          </span>
          <span aria-hidden className="hidden sm:inline">
            {full}
          </span>
        </span>
        {jumps !== null && (
          <span className="shrink-0 text-text-dim tabular-nums">
            <span aria-hidden className="hidden sm:inline">
              ·{' '}
            </span>
            {t('travel.starMap.trip.jumps', { count: jumps, jumps: formatNumber(jumps) })}
          </span>
        )}
        <span aria-hidden className="hidden text-text-dim sm:inline">
          ·
        </span>
        <Link
          to={`${tabPath(TRAVEL_TABS, 'route')}${location.search}`}
          className={cx('shrink-0', inlineLinkClassName)}
        >
          {t('travel.starMap.trip.editOnRoute')}
        </Link>
      </div>
      <LinkedKillsMapLine routeIds={plan.routeIds} />
    </div>
  );
}
