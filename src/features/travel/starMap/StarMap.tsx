import { useGesture } from '@use-gesture/react';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import {
  boundsCamera,
  centreOn,
  easeInOut,
  flyFrame,
  starMapZoomBounds,
  type Camera,
  type Size,
} from '@/engine/starMap/camera';
import { nearestSystem } from '@/engine/starMap/hitTest';
import type { StarMapModel } from '@/engine/starMap/model';
import { wheelZoomFactor, zoomAround } from '@/features/fittings/shipTree/mapCamera';
import { cx } from '@/lib/cx';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import { TRADE_HUBS } from '@/market/hubs';
import type { LayerData, MapLayer } from './layers/types';
import { MAP_OVERLAYS } from './overlays/registry';
import type { OverlayFrame } from './overlays/types';
import { StarMapContext, type MapTrip, type StarMapApi } from './starMapContext';
import {
  mapView,
  prepareLayer,
  renderFrame,
  type FrameState,
  type StaticCache,
} from './starMapRender';

const FLY_MS = 350;
const SETTLE_MS = 150;
const BUTTON_ZOOM = 1.4;
const KEY_PAN_PX = 80;
const FOCUS_SPAN = 520;
const FIT_INSET = { top: 56, right: 96, bottom: 24, left: 28 };
const WORLD_INSET = { top: 16, right: 16, bottom: 16, left: 16 };
const HUB_IDS: ReadonlySet<number> = new Set(TRADE_HUBS.map((h) => h.systemId));

interface Viewport extends Size {
  dpr: number;
}

export interface StarMapProps {
  model: StarMapModel;
  layer: MapLayer;
  data: LayerData<unknown>;
  selectedId: number | null;
  onSelect: (systemId: number | null) => void;
  focusId?: number | null;
  homeId?: number | null;
  drawerOpen?: boolean;
  sidePanelOpen?: boolean;
  trip?: MapTrip | null;
  fitRequest?: { ids: readonly number[] } | null;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

const focusZoom = (size: Size) => Math.min(size.width, size.height) / FOCUS_SPAN;
const LIMIT_EPSILON = 1.001;

const SIDE_PANEL_REM = 25;

function sidePanelCover(root: HTMLElement | null): number {
  if (!root) return 0;
  const doc = document.documentElement;
  const rem = parseFloat(getComputedStyle(doc).fontSize) || 16;
  const panelLeft = doc.clientWidth - Math.min(doc.clientWidth, SIDE_PANEL_REM * rem);
  return Math.max(0, root.getBoundingClientRect().right - panelLeft);
}

export function StarMap({
  model,
  layer,
  data,
  selectedId,
  onSelect,
  focusId = null,
  homeId = null,
  drawerOpen = false,
  sidePanelOpen = false,
  trip = null,
  fitRequest = null,
  footer,
  children,
  className,
}: StarMapProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = usePrefersReducedMotion();
  const [size, setSize] = useState<Viewport>({ width: 0, height: 0, dpr: 1 });
  const [overlayMap, setOverlayMap] = useState<ReadonlyMap<string, OverlayFrame>>(new Map());
  const [limits, setLimits] = useState({ min: false, max: false });
  const cam = useRef<Camera | null>(null);
  const hover = useRef<number | null>(null);
  const userMoved = useRef(false);
  const camSize = useRef<Size | null>(null);
  const flight = useRef(0);
  const frame = useRef(0);
  const staticCache = useRef<StaticCache | null>(null);
  const lastMoveAt = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const redraw = useRef<() => void>(() => {});
  const latest = useRef<Omit<FrameState, 'camera' | 'hoverId'> | null>(null);

  const prepared = useMemo(() => prepareLayer(model, layer, data), [model, layer, data]);
  const overlays = useMemo(
    () => [...overlayMap.values()].sort((a, b) => a.order - b.order),
    [overlayMap]
  );
  const fitIds = overlays.find((o) => o.fitIds && o.fitIds.length > 1)?.fitIds ?? null;
  const bounds = useMemo(() => starMapZoomBounds(model.size, size), [model.size, size]);
  const covered = drawerOpen ? size.height / 2 : 0;
  const coverRight = useCallback(
    () => (sidePanelOpen ? sidePanelCover(rootRef.current) : 0),
    [sidePanelOpen]
  );

  useObservedMeasure(
    () => (rootRef.current ? [rootRef.current] : null),
    () => {
      const el = rootRef.current;
      if (el)
        setSize({
          width: el.clientWidth,
          height: el.clientHeight,
          dpr: window.devicePixelRatio || 1,
        });
    },
    []
  );

  const fitCamera = useCallback(
    (ids: readonly number[], covers = true): Camera | null => {
      const pts = ids.flatMap((id) => model.byId.get(id) ?? []);
      if (pts.length < 2) return null;
      const inset = covers
        ? {
            ...FIT_INSET,
            bottom: FIT_INSET.bottom + covered,
            right: FIT_INSET.right + coverRight(),
          }
        : FIT_INSET;
      return boundsCamera(pts, size, inset, bounds.max);
    },
    [model, size, covered, coverRight, bounds.max]
  );

  const homeCamera = useCallback(
    (fit: readonly number[] | null): Camera => {
      const fitted = fit && fitCamera(fit);
      if (fitted) return fitted;
      const home = homeId === null ? undefined : model.byId.get(homeId);
      if (home) return centreOn(home, size, focusZoom(size), covered);
      return boundsCamera(model.systems, size, WORLD_INSET);
    },
    [model, size, homeId, covered, fitCamera]
  );

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const st = latest.current;
    if (!canvas || !st || !st.size.width || !st.size.height) return;
    if (!cam.current || (!userMoved.current && camSize.current !== st.size)) {
      camSize.current = st.size;
      const focus = focusId === null ? undefined : model.byId.get(focusId);
      cam.current = focus
        ? centreOn(focus, st.size, focusZoom(st.size), covered, coverRight())
        : homeCamera(fitIds);
    }
    const z = cam.current.z;
    const min = z <= bounds.min * LIMIT_EPSILON;
    const max = z >= bounds.max / LIMIT_EPSILON;
    setLimits((l) => (l.min === min && l.max === max ? l : { min, max }));
    const mode = renderFrame(
      canvas.getContext('2d')!,
      { ...st, camera: cam.current, hoverId: hover.current },
      staticCache,
      performance.now() - lastMoveAt.current < SETTLE_MS
    );
    clearTimeout(settle.current);
    if (mode === 'scaled')
      settle.current = setTimeout(() => {
        lastMoveAt.current = 0;
        if (!frame.current) frame.current = requestAnimationFrame(redraw.current);
      }, SETTLE_MS);
    if (rootRef.current) rootRef.current.dataset.zoom = cam.current.z.toFixed(3);
  }, [focusId, model, covered, coverRight, homeCamera, fitIds, bounds]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  useLayoutEffect(() => {
    redraw.current = draw;
    latest.current = {
      model,
      layer: prepared,
      size,
      dpr: size.dpr,
      selectedId,
      overlays,
      hubIds: HUB_IDS,
    };
    schedule();
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      cancelAnimationFrame(flight.current);
      clearTimeout(settle.current);
    },
    []
  );

  const move = useCallback(
    (next: Camera) => {
      cancelAnimationFrame(flight.current);
      userMoved.current = true;
      lastMoveAt.current = performance.now();
      cam.current = next;
      schedule();
    },
    [schedule]
  );

  const flyTo = useCallback(
    (target: Camera) => {
      const from = cam.current;
      cancelAnimationFrame(flight.current);
      if (!from || reduceMotion) {
        cam.current = target;
        schedule();
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / FLY_MS);
        cam.current = flyFrame(from, target, size, easeInOut(p));
        lastMoveAt.current = p < 1 ? now : 0;
        schedule();
        if (p < 1) flight.current = requestAnimationFrame(step);
      };
      flight.current = requestAnimationFrame(step);
    },
    [reduceMotion, schedule, size]
  );

  const flyToSystem = useCallback(
    (id: number) => {
      const s = model.byId.get(id);
      if (!s || !size.width) return;
      flyTo(
        centreOn(s, size, Math.max(cam.current?.z ?? 0, focusZoom(size)), covered, coverRight())
      );
    },
    [model, size, covered, coverRight, flyTo]
  );

  const onFocus = useEffectEvent((id: number) => flyToSystem(id));
  useEffect(() => {
    if (focusId !== null) onFocus(focusId);
  }, [focusId, drawerOpen, sidePanelOpen]);

  const onFit = useEffectEvent((ids: readonly number[] | null) => {
    if (!userMoved.current && focusId === null && size.width) flyTo(homeCamera(ids));
  });
  useEffect(() => onFit(fitIds), [fitIds, homeId]);

  const onFitRequest = useEffectEvent((ids: readonly number[]) => {
    const target = size.width ? fitCamera(ids, false) : null;
    if (!target) return;
    userMoved.current = true;
    flyTo(target);
  });
  useEffect(() => {
    if (fitRequest) onFitRequest(fitRequest.ids);
  }, [fitRequest]);

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => {
      if (cam.current) move(zoomAround(cam.current, factor, px, py, 1, bounds));
    },
    [bounds, move]
  );

  const register = useCallback((f: OverlayFrame) => {
    setOverlayMap((m) => new Map(m).set(f.id, f));
    return () =>
      setOverlayMap((m) => {
        const next = new Map(m);
        if (next.get(f.id) === f) next.delete(f.id);
        return next;
      });
  }, []);

  const api = useMemo<StarMapApi>(
    () => ({ model, selectedId, trip, overlays, select: onSelect, flyTo: flyToSystem, register }),
    [model, selectedId, trip, overlays, onSelect, flyToSystem, register]
  );

  const pointAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [clientX - rect.left, clientY - rect.top] as const;
  };

  const hitAt = (px: number, py: number): (() => void) | null => {
    const c = cam.current;
    const st = latest.current;
    if (!c || !st) return null;
    const view = mapView(canvasRef.current!.getContext('2d')!, { ...st, camera: c, hoverId: null });
    for (const o of [...overlays].reverse()) {
      const target = o.hitTargets?.(view).find((h) => Math.hypot(h.x - px, h.y - py) <= h.radius);
      if (target) return target.onHit;
    }
    const id = nearestSystem(model.systems, c, px, py);
    return () => onSelect(id);
  };

  useGesture(
    {
      onDrag: ({ tap, pinching, cancel, delta: [dx, dy], event }) => {
        if (pinching) return cancel();
        const c = cam.current;
        if (!c) return;
        if (tap) {
          const e = event as PointerEvent;
          hitAt(...pointAt(e.clientX, e.clientY))?.();
          return;
        }
        move({ ...c, x: c.x + dx, y: c.y + dy });
      },
      onMove: ({ event, dragging }) => {
        const c = cam.current;
        if (!c || dragging) return;
        const e = event as PointerEvent;
        const [px, py] = pointAt(e.clientX, e.clientY);
        const id = nearestSystem(model.systems, c, px, py);
        if (id === hover.current) return;
        hover.current = id;
        canvasRef.current!.style.cursor = id === null ? '' : 'pointer';
        schedule();
      },
      onWheel: ({ delta: [, dy], event }) => {
        event.preventDefault();
        if (dy === 0) return;
        const e = event as WheelEvent;
        zoomAt(wheelZoomFactor(dy), ...pointAt(e.clientX, e.clientY));
      },
      onPinch: ({ origin: [ox, oy], offset: [z], event }) => {
        event.preventDefault();
        const c = cam.current;
        if (c && z !== c.z) zoomAt(z / c.z, ...pointAt(ox, oy));
      },
    },
    {
      target: canvasRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { scaleBounds: bounds, from: () => [cam.current?.z ?? 1, 0] },
    }
  );

  function onKeyDown(e: KeyboardEvent) {
    if (e.target !== e.currentTarget) return;
    const pans: Record<string, [number, number]> = {
      ArrowLeft: [KEY_PAN_PX, 0],
      ArrowRight: [-KEY_PAN_PX, 0],
      ArrowUp: [0, KEY_PAN_PX],
      ArrowDown: [0, -KEY_PAN_PX],
    };
    const c = cam.current;
    if (!c) return;
    if (pans[e.key]) {
      e.preventDefault();
      const [dx, dy] = pans[e.key];
      move({ ...c, x: c.x + dx, y: c.y + dy });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomAt(BUTTON_ZOOM, size.width / 2, size.height / 2);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomAt(1 / BUTTON_ZOOM, size.width / 2, size.height / 2);
    }
  }

  return (
    <StarMapContext.Provider value={api}>
      <div
        ref={rootRef}
        role="application"
        aria-label={t('travel.starMap.applicationLabel')}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={cx(
          'relative overflow-hidden rounded-xs border border-line bg-bg',
          focusRingClassName,
          className
        )}
      >
        <canvas
          ref={canvasRef}
          width={Math.round(size.width * size.dpr)}
          height={Math.round(size.height * size.dpr)}
          style={{ width: size.width, height: size.height }}
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        />
        {MAP_OVERLAYS.map((Overlay, i) => (
          <Overlay key={i} />
        ))}
        {children}
        <div className="absolute right-2 bottom-2 flex flex-col gap-1 rounded-xs border border-line bg-panel/90 p-1">
          <IconButton
            size="md"
            icon={<Icon.ZoomIn />}
            label={t('travel.starMap.zoomIn')}
            aria-disabled={limits.max}
            onClick={() => zoomAt(BUTTON_ZOOM, size.width / 2, size.height / 2)}
          />
          <IconButton
            size="md"
            icon={<Icon.ZoomOut />}
            label={t('travel.starMap.zoomOut')}
            aria-disabled={limits.min}
            onClick={() => zoomAt(1 / BUTTON_ZOOM, size.width / 2, size.height / 2)}
          />
          <Tooltip content={t('travel.starMap.fitHint')}>
            <Button size="sm" onClick={() => flyTo(homeCamera(fitIds))}>
              {t('travel.starMap.fit')}
            </Button>
          </Tooltip>
        </div>
      </div>
      {footer}
    </StarMapContext.Provider>
  );
}
