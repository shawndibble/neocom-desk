import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { TRAVEL_TABS } from '@/app/pageTabs';
import type { StarMapModel } from '@/engine/starMap/model';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { formatNumber } from '@/lib/numberLocale';
import { tabPath } from '@/lib/pageTabs';
import type { RouteSafetyLeg } from '../../useRouteSafety';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { useMapOverlay, useStarMap } from '../starMapContext';
import {
  drawChevrons,
  drawRoadCasing,
  drawRoadLine,
  drawStopDisc,
  HOLE_COLOR,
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

const DASH: Record<SegmentKind, readonly number[]> = {
  gate: [],
  hole: [6, 5],
  bridge: [8, 6],
  jump: [2, 7],
};

interface Plan {
  discs: StopDisc[];
  segments: TripSegment[];
  fitIds: number[];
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
  };
}

export default function TripOverlay() {
  const { t } = useTranslation();
  const location = useLocation();
  const { model, trip } = useStarMap();
  const rangeOn = useJumpDriveRange((s) => s.originId !== null);
  const state = trip?.state;
  const legs = state?.kind === 'route' ? state.legs : null;
  const jumps = state?.kind === 'route' ? (state.trip?.summary.jumps ?? null) : null;
  const start = t('travel.starMap.trip.start');

  const fromId = trip?.fromId ?? null;
  const stops = trip?.stops;
  const plan = useMemo(
    () => (stops && stops.length > 0 ? planTrip(model, fromId, stops, legs, start) : null),
    [model, fromId, stops, legs, start]
  );

  const frame = useMemo<OverlayFrame | null>(() => {
    const shown = plan;
    if (!shown) return null;
    return {
      id: 'trip',
      order: 50,
      labelIds: shown.discs.map((d) => d.systemId),
      labelGap: STOP_LABEL_GAP,
      fitIds: shown.fitIds,
      drawUnder: ({ ctx, toScreen }) => {
        const lines = shown.segments.map((s) => ({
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
      draw: ({ ctx, toScreen }) => {
        for (const d of shown.discs) {
          const p = toScreen(d.systemId);
          if (p) drawStopDisc(ctx, p.x, p.y, d.label);
        }
      },
    };
  }, [plan]);
  useMapOverlay(frame);

  if (rangeOn || !plan || plan.discs.length < 2) return null;
  const names = plan.discs.map((d) => model.byId.get(d.systemId)!.name);
  return (
    <div className="absolute top-2 left-2 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm md:max-w-[calc(100%-1rem)]">
      <span className="font-semibold">{names.join(' → ')}</span>
      {jumps !== null && (
        <span className="text-text-dim tabular-nums">
          <span aria-hidden>· </span>
          {t('travel.starMap.trip.jumps', { count: jumps, jumps: formatNumber(jumps) })}
        </span>
      )}
      <span aria-hidden className="text-text-dim">
        ·
      </span>
      <Link
        to={`${tabPath(TRAVEL_TABS, 'route')}${location.search}`}
        className={inlineLinkClassName}
      >
        {t('travel.starMap.trip.editOnRoute')}
      </Link>
    </div>
  );
}
