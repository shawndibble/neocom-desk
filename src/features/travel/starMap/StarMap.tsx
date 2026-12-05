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
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, SegmentedControl, Tooltip } from '@/components/ui';
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/ContextMenu';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { isContextMenuKey } from '@/components/ui/liftAfterHold';
import { MENU_COLLISION_PADDING } from '@/components/ui/menuStyles';
import * as Icon from '@/components/ui/icons';
import { clamp } from '@/engine/math';
import { wheelZoomFactor, zoomAround } from '@/engine/mapCamera';
import {
  easeInOut,
  toScreen,
  flyFrame,
  starMapZoomBounds,
  targetCamera,
  type Camera,
  type CameraIntent,
  type Insets,
  type Size,
} from '@/engine/starMap/camera';
import { labelAt, nearestSystem, type LabelBox } from '@/engine/starMap/hitTest';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import {
  depthCue,
  FLAT_POSE,
  SIDE_ON_TILT,
  OPEN_POSE,
  orbitModel,
  placeOrbit,
  switchPose,
  turnPose,
  type Pose,
} from '@/engine/starMap/orbit';
import { loadSystemPositions } from '@/sde/loadMarketSde';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { cx } from '@/lib/cx';
import { COARSE_POINTER_QUERY, useMediaQuery, usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import type { LayerData, MapLayer } from './layers/types';
import { MAP_OVERLAYS } from './overlays/registry';
import { SIDE_PANEL_REM } from './panel/sidePanelWidth';
import type { OverlayFrame } from './overlays/types';
import {
  StarMapContext,
  type BottomCover,
  type MapTrip,
  type MapViewMode,
  type StarMapApi,
} from './starMapContext';
import { prepareLayer } from './mapBake';
import { renderFrame, type DepthFrame, type FrameState, type StaticCache } from './starMapRender';
import { menuAnchorX } from './systemMenuWidth';
import { useTouchHold } from './useTouchHold';

const FLY_MS = 350;
const SWITCH_MS = 900;
const HINT_MS = 8000;
const EDGE_PX = 8;
const NOTICE =
  'absolute bottom-2 left-2 max-w-[calc(100%-11rem)] rounded-xs border border-line bg-panel/90 px-2.5 py-1.5 text-sm text-text-dim';
const SETTLE_MS = 150;
const BUTTON_ZOOM = 1.4;
const KEY_PAN_PX = 80;
const NO_COVER: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export interface SystemMenuTarget {
  system: MapSystem;
  anchorX: number;
  anchorY: number;
}

interface Viewport extends Size {
  dpr: number;
}

export interface StarMapProps {
  model: StarMapModel;
  view?: MapViewMode;
  onViewChange?: (view: MapViewMode) => void;
  viewLockedReason?: string;
  layer: MapLayer;
  data: LayerData<unknown>;
  selectedId: number | null;
  onSelect: (systemId: number | null) => void;
  homeId?: number | null;
  hideMyLocation?: boolean;
  cover?: 'bottom' | 'right' | null;
  trip?: MapTrip | null;
  onOpenRegion?: (regionId: number) => void;
  onUserMove?: () => void;
  systemMenu?: (target: SystemMenuTarget) => ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

const LIMIT_EPSILON = 1.001;

function sidePanelCover(root: HTMLElement | null): number {
  if (!root) return 0;
  const doc = document.documentElement;
  const rem = parseFloat(getComputedStyle(doc).fontSize) || 16;
  const panelLeft = doc.clientWidth - Math.min(doc.clientWidth, SIDE_PANEL_REM * rem);
  return Math.max(0, root.getBoundingClientRect().right - panelLeft);
}

function controlsBox(root: HTMLElement | null, controls: HTMLElement | null) {
  if (!root || !controls) return null;
  const r = root.getBoundingClientRect();
  const c = controls.getBoundingClientRect();
  return { x: c.left - r.left, y: c.top - r.top, w: c.width, h: c.height };
}

export function StarMap({
  model: flatModel,
  view = '2d',
  onViewChange,
  viewLockedReason,
  layer,
  data,
  selectedId,
  onSelect,
  homeId = null,
  hideMyLocation = false,
  cover = null,
  trip = null,
  onOpenRegion,
  onUserMove,
  systemMenu,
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
  const userMove = useRef(onUserMove);
  const flight = useRef(0);
  const frame = useRef(0);
  const staticCache = useRef<StaticCache | null>(null);
  const lastMoveAt = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focusAfterSwitch = useRef<number | null>(null);
  const flyNow = useRef<(intent: CameraIntent) => void>(() => {});
  const redraw = useRef<() => void>(() => {});
  const latest = useRef<Omit<FrameState, 'camera' | 'hoverId' | 'depth' | 'controls'> | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const regionLabels = useRef<LabelBox[]>([]);
  const pose = useRef<Pose>(FLAT_POSE);
  const depth = useRef<DepthFrame | null>(null);
  const switching = useRef(0);
  const coarsePointer = useMediaQuery(COARSE_POINTER_QUERY);
  const tapSlop = coarsePointer ? 8 : 3;
  const [menuTarget, setMenuTarget] = useState<SystemMenuTarget | null>(null);
  const pendingMenuSystem = useRef<MapSystem | null>(null);
  const [hint, setHint] = useState(false);
  const [orbitOn, setOrbitOn] = useState(false);
  const [wantOrbit, setWantOrbit] = useState(view === '3d');
  if (view === '3d' && !wantOrbit) setWantOrbit(true);
  const positions = useKeyedLoad(wantOrbit ? 'positions' : null, loadSystemPositions);
  const positionData = positions.status === 'ready' ? positions.data : null;
  const orbit = useMemo(
    () => (positionData ? orbitModel(flatModel, positionData) : null),
    [flatModel, positionData]
  );
  const model = orbitOn && orbit ? orbit.model : flatModel;
  const turning = view === '3d' && orbitOn;

  const prepared = useMemo(() => prepareLayer(flatModel, layer, data), [flatModel, layer, data]);
  const overlays = useMemo(
    () => [...overlayMap.values()].sort((a, b) => a.order - b.order),
    [overlayMap]
  );
  const fitIds = overlays.find((o) => o.fitIds && o.fitIds.length > 1)?.fitIds ?? null;
  const bounds = useMemo(() => starMapZoomBounds(model.size, size), [model.size, size]);
  const [controlsRight, setControlsRight] = useState(0);
  const [controlsPx, setControlsPx] = useState(0);
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const [sheetSettled, setSheetSettled] = useState(true);
  const [sheetPx, setSheetPx] = useState<number | null>(null);
  const sheetRef = useRef<number | null>(null);
  const setBottomCover = useCallback((next: BottomCover | null) => {
    setSheet(next?.el ?? null);
    setSheetSettled(next?.settled ?? true);
    if (next) return;
    sheetRef.current = null;
    setSheetPx(null);
  }, []);
  const measureSheet = useCallback(() => {
    const root = rootRef.current;
    if (!sheet || !root) return;
    const box = root.getBoundingClientRect();
    const px = clamp(box.bottom - sheet.getBoundingClientRect().top, 0, box.height);
    sheetRef.current = px;
    setSheetPx(px);
  }, [sheet]);
  useObservedMeasure(
    () => (sheet && rootRef.current ? [rootRef.current, sheet] : null),
    measureSheet,
    [sheet, measureSheet],
    { layout: true }
  );
  useEffect(() => {
    if (!sheet) return;
    const options = { capture: true, passive: true } as const;
    window.addEventListener('scroll', measureSheet, options);
    return () => window.removeEventListener('scroll', measureSheet, options);
  }, [sheet, measureSheet]);
  const sheetCover = useCallback(
    (px: number | null) => (cover === 'bottom' ? (px ?? size.height / 2) : 0),
    [cover, size.height]
  );
  const bottomCover = sheetCover(sheetPx);
  useLayoutEffect(() => {
    setControlsRight(cover === 'right' ? sidePanelCover(rootRef.current) : 0);
    setControlsPx(controlsRef.current?.offsetHeight ?? 0);
  }, [cover, size]);
  const coverInsets = useCallback(
    (): Insets => ({
      ...NO_COVER,
      bottom: sheetCover(sheetRef.current),
      right: cover === 'right' ? sidePanelCover(rootRef.current) : 0,
    }),
    [cover, sheetCover]
  );
  const aim = useCallback(
    (intent: CameraIntent, covered = true): Camera | null =>
      size.width
        ? targetCamera(intent, {
            model,
            size,
            cover: covered ? coverInsets() : NO_COVER,
            bounds,
          })
        : null,
    [model, size, coverInsets, bounds]
  );
  const homeIntent: CameraIntent = model.regionView
    ? { kind: 'home', fitIds: null, homeId: null }
    : { kind: 'home', fitIds, homeId };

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

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const st = latest.current;
    if (!canvas || !st || !cam.current || !st.size.width || !st.size.height) return;
    const z = cam.current.z;
    const min = z <= bounds.min * LIMIT_EPSILON;
    const max = z >= bounds.max / LIMIT_EPSILON;
    setLimits((l) => (l.min === min && l.max === max ? l : { min, max }));
    const { plan, regionLabels: labels } = renderFrame(
      canvas.getContext('2d')!,
      {
        ...st,
        camera: cam.current,
        hoverId: hover.current,
        depth: depth.current,
        controls: controlsBox(rootRef.current, controlsRef.current),
      },
      staticCache,
      performance.now() - lastMoveAt.current < SETTLE_MS
    );
    regionLabels.current = labels;
    clearTimeout(settle.current);
    if (plan === 'scaled' || plan === 'moving')
      settle.current = setTimeout(() => {
        lastMoveAt.current = 0;
        if (!frame.current) frame.current = requestAnimationFrame(redraw.current);
      }, SETTLE_MS);
    if (rootRef.current) rootRef.current.dataset.zoom = cam.current.z.toFixed(3);
  }, [bounds]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const onResize = useEffectEvent(() => {
    if (!size.width || !size.height || (cam.current && userMoved.current)) return;
    const focus = selectedId === null ? null : aim({ kind: 'system', id: selectedId, minZ: 0 });
    cam.current = focus ?? aim(homeIntent);
  });
  useLayoutEffect(() => onResize(), [size]);

  useLayoutEffect(() => {
    redraw.current = draw;
    flyNow.current = fly;
    userMove.current = onUserMove;
    latest.current = {
      model,
      layer: prepared,
      size,
      dpr: size.dpr,
      selectedId,
      overlays,
    };
    schedule();
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      cancelAnimationFrame(flight.current);
      cancelAnimationFrame(switching.current);
      clearTimeout(settle.current);
    },
    []
  );

  const markUserMoved = useCallback(() => {
    userMoved.current = true;
    userMove.current?.();
    setHint(false);
  }, []);

  const move = useCallback(
    (next: Camera) => {
      cancelAnimationFrame(flight.current);
      markUserMoved();
      lastMoveAt.current = performance.now();
      cam.current = next;
      schedule();
    },
    [schedule, markUserMoved]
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

  const fly = useCallback(
    (intent: CameraIntent, covered = true): boolean => {
      const target = aim(intent, covered);
      if (target) flyTo(target);
      return target !== null;
    },
    [aim, flyTo]
  );
  const onFocus = useEffectEvent((id: number) => {
    setHint(false);
    if (switching.current) focusAfterSwitch.current = id;
    else fly({ kind: 'system', id, minZ: cam.current?.z ?? 0 });
  });
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(id);
  }, [hint]);
  useEffect(() => {
    if (selectedId !== null) onFocus(selectedId);
  }, [selectedId, cover, sheet, sheetSettled]);

  const onHome = useEffectEvent(() => {
    if (!userMoved.current && selectedId === null && !switching.current) fly(homeIntent);
  });
  useEffect(() => onHome(), [fitIds, homeId]);

  const goToMyLocation = () => {
    if (homeId === null) return;
    userMove.current?.();
    if (homeId === selectedId) fly({ kind: 'system', id: homeId, minZ: cam.current?.z ?? 0 });
    else onSelect(homeId);
  };

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => {
      if (cam.current) move(zoomAround(cam.current, factor, px, py, bounds));
    },
    [bounds, move]
  );

  const place = useCallback(
    (next: Pose) => {
      if (!orbit) return;
      const c = cam.current;
      const systems = orbit.model.systems;
      let pivot = orbit.model.indexOf.get(latest.current?.selectedId ?? NaN) ?? -1;
      if (c && pivot < 0) {
        let best = Infinity;
        systems.forEach((s, i) => {
          const d = Math.hypot(s.x * c.z + c.x - size.width / 2, s.y * c.z + c.y - size.height / 2);
          if (d < best) [best, pivot] = [d, i];
        });
      }
      const before = pivot >= 0 ? { x: systems[pivot].x, y: systems[pivot].y } : null;
      placeOrbit(orbit, next);
      pose.current = next;
      depth.current = {
        band: orbit.band,
        ...depthCue(next),
        sideOn: next.tilt > SIDE_ON_TILT,
        slide: next.slide,
      };
      if (c && before) {
        const after = systems[pivot];
        cam.current = {
          ...c,
          x: c.x + (before.x - after.x) * c.z,
          y: c.y + (before.y - after.y) * c.z,
        };
      }
      schedule();
    },
    [orbit, size, schedule]
  );

  const animatePose = useCallback(
    (to: Pose, done?: () => void) => {
      cancelAnimationFrame(switching.current);
      const from = pose.current;
      if (reduceMotion) {
        place(to);
        done?.();
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / SWITCH_MS);
        lastMoveAt.current = now;
        place(switchPose(from, to, p));
        if (p < 1) switching.current = requestAnimationFrame(step);
        else {
          switching.current = 0;
          const id = focusAfterSwitch.current;
          focusAfterSwitch.current = null;
          if (id !== null && (latest.current?.selectedId ?? id) === id)
            flyNow.current({ kind: 'system', id, minZ: cam.current?.z ?? 0 });
          done?.();
        }
      };
      switching.current = requestAnimationFrame(step);
    },
    [place, reduceMotion]
  );

  const onView = useEffectEvent(() => {
    if (!orbit) return;
    if (view === '3d') {
      if (!orbitOn) {
        place(FLAT_POSE);
        setOrbitOn(true);
        setHint(selectedId === null);
      }
      if (pose.current.slide < 1) animatePose(OPEN_POSE);
    } else if (orbitOn)
      animatePose(FLAT_POSE, () => {
        depth.current = null;
        setOrbitOn(false);
        setHint(false);
      });
  });
  useEffect(() => onView(), [view, orbit]);

  const turn = useCallback(
    (dx: number, dy: number) => {
      cancelAnimationFrame(switching.current);
      markUserMoved();
      cancelAnimationFrame(flight.current);
      switching.current = 0;
      focusAfterSwitch.current = null;
      lastMoveAt.current = performance.now();
      place({ ...turnPose(pose.current, dx, dy), slide: 1 });
    },
    [place, markUserMoved]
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
    () => ({
      model,
      selectedId,
      trip,
      overlays,
      select: onSelect,
      flyTo: (id) => {
        if (switching.current) focusAfterSwitch.current = id;
        else if (fly({ kind: 'system', id, minZ: cam.current?.z ?? 0 })) userMoved.current = true;
      },
      register,
      setBottomCover,
    }),
    [model, selectedId, trip, overlays, onSelect, fly, register, setBottomCover]
  );

  const pointAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [clientX - rect.left, clientY - rect.top] as const;
  };
  const regionAt = (px: number, py: number): number | null =>
    onOpenRegion ? labelAt(regionLabels.current, px, py) : null;
  const systemAt = (px: number, py: number) => {
    const c = cam.current;
    const id = c && regionAt(px, py) === null ? nearestSystem(model.systems, c, px, py) : null;
    return id === null ? undefined : model.byId.get(id);
  };
  const openMenuFor = (system: MapSystem | undefined, clientX: number, clientY: number) => {
    if (!system || !systemMenu) return false;
    pendingMenuSystem.current = system;
    const viewport = document.documentElement.clientWidth;
    return (
      canvasRef.current?.dispatchEvent(
        new window.MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: menuAnchorX(clientX, viewport, MENU_COLLISION_PADDING),
          clientY,
        })
      ) === false
    );
  };
  const hold = useTouchHold(tapSlop, (clientX, clientY) =>
    openMenuFor(systemAt(...pointAt(clientX, clientY)), clientX, clientY)
  );

  function onCanvasMenu(event: MouseEvent) {
    const [px, py] = pointAt(event.clientX, event.clientY);
    const pending = pendingMenuSystem.current;
    pendingMenuSystem.current = null;
    const system = systemMenu ? (pending ?? systemAt(px, py)) : undefined;
    if (!system) {
      (event as { defaultPrevented: boolean }).defaultPrevented = true;
      return;
    }
    hold.menuOpened();
    setMenuTarget({ system, anchorX: px, anchorY: py });
  }

  useGesture(
    {
      onDrag: ({ tap, pinching, cancel, delta: [dx, dy], event }) => {
        if (pinching || hold.isHeld()) return cancel();
        const c = cam.current;
        if (!c) return;
        if (tap) {
          const e = event as PointerEvent;
          const [px, py] = pointAt(e.clientX, e.clientY);
          const region = regionAt(px, py);
          if (region !== null) onOpenRegion?.(region);
          else onSelect(nearestSystem(model.systems, c, px, py));
          return;
        }
        if (turning && !(event as PointerEvent).shiftKey) turn(dx, dy);
        else move({ ...c, x: c.x + dx, y: c.y + dy });
      },
      onMove: ({ event, dragging }) => {
        const c = cam.current;
        if (!c || dragging) return;
        const e = event as PointerEvent;
        const [px, py] = pointAt(e.clientX, e.clientY);
        const onRegion = regionAt(px, py) !== null;
        const id = onRegion ? null : nearestSystem(model.systems, c, px, py);
        canvasRef.current!.style.cursor = onRegion || id !== null ? 'pointer' : '';
        if (id === hover.current) return;
        hover.current = id;
        schedule();
      },
      onWheel: ({ delta: [, dy], event }) => {
        event.preventDefault();
        if (dy === 0) return;
        const e = event as WheelEvent;
        zoomAt(wheelZoomFactor(dy), ...pointAt(e.clientX, e.clientY));
      },
      onPinch: ({ origin: [ox, oy], offset: [z], memo, event }) => {
        event.preventDefault();
        if (hold.isHeld()) return memo;
        const from = cam.current;
        if (from && turning && memo) {
          const [mx, my] = memo as [number, number];
          move({ ...from, x: from.x + ox - mx, y: from.y + oy - my });
        }
        const c = cam.current;
        if (c && z !== c.z) zoomAt(z / c.z, ...pointAt(ox, oy));
        return [ox, oy];
      },
    },
    {
      target: canvasRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true, tapsThreshold: tapSlop },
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
    if (isContextMenuKey(e)) {
      const s = selectedId === null ? undefined : model.byId.get(selectedId);
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!s || !rect) return;
      e.preventDefault();
      const at = toScreen(c, s);
      openMenuFor(s, rect.left + at.x, rect.top + at.y);
    } else if (pans[e.key]) {
      e.preventDefault();
      const [dx, dy] = pans[e.key];
      if (turning && !e.shiftKey) turn(-dx, -dy);
      else move({ ...c, x: c.x + dx, y: c.y + dy });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomAt(BUTTON_ZOOM, size.width / 2, size.height / 2);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomAt(1 / BUTTON_ZOOM, size.width / 2, size.height / 2);
    }
  }

  const noticeStyle = cover === 'bottom' ? { bottom: bottomCover + EDGE_PX } : undefined;
  return (
    <StarMapContext.Provider value={api}>
      <div
        ref={rootRef}
        role="application"
        aria-label={t(
          turning ? 'travel.starMap.applicationLabel3d' : 'travel.starMap.applicationLabel'
        )}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={cx(
          'relative overflow-hidden rounded-xs border border-line bg-bg',
          focusRingClassName,
          className
        )}
      >
        <ContextMenu>
          <ContextMenuTrigger asChild onContextMenu={onCanvasMenu} {...hold.handlers}>
            <canvas
              ref={canvasRef}
              width={Math.round(size.width * size.dpr)}
              height={Math.round(size.height * size.dpr)}
              style={{ width: size.width, height: size.height }}
              className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
              onPointerLeave={() => {
                if (hover.current === null) return;
                hover.current = null;
                schedule();
              }}
            />
          </ContextMenuTrigger>
          {menuTarget && systemMenu?.(menuTarget)}
        </ContextMenu>
        {MAP_OVERLAYS.map((Overlay, i) => (
          <Overlay key={i} />
        ))}
        {children}
        {view === '3d' && !orbitOn && positions.status !== 'ready' && (
          <p className={cx(NOTICE, 'flex items-center gap-2')} style={noticeStyle}>
            {positions.status === 'failed' ? (
              <>
                <span className="text-warning">{t('travel.starMap.view.failed')}</span>
                <Button size="sm" onClick={positions.retry}>
                  {t('common.retry')}
                </Button>
              </>
            ) : (
              t('travel.starMap.view.loading')
            )}
          </p>
        )}
        {hint && (
          <p className={NOTICE} style={noticeStyle}>
            {t(coarsePointer ? 'travel.starMap.view.hintTouch' : 'travel.starMap.view.hintMouse')}
          </p>
        )}
        <div
          ref={controlsRef}
          className={cx(
            'pointer-events-none absolute flex items-end gap-1',
            cover === 'bottom' &&
              size.height - bottomCover < controlsPx + 2 * EDGE_PX &&
              'invisible'
          )}
          style={{
            right: EDGE_PX + controlsRight,
            bottom: bottomCover + EDGE_PX,
          }}
        >
          {onViewChange && (
            <div className="pointer-events-auto rounded-xs bg-panel/90">
              <SegmentedControl
                size="sm"
                label={t('travel.starMap.view.label')}
                options={[
                  { value: '2d', label: t('travel.starMap.view.twoD') },
                  {
                    value: '3d',
                    label: t('travel.starMap.view.threeD'),
                    disabled: viewLockedReason !== undefined,
                    disabledReason: viewLockedReason,
                  },
                ]}
                value={view}
                onChange={onViewChange}
              />
            </div>
          )}
          <div className="pointer-events-auto flex flex-col gap-1 rounded-xs border border-line bg-panel/90 p-1">
            {!hideMyLocation && (
              <IconButton
                size="md"
                icon={<Icon.MyLocation />}
                label={t('travel.starMap.myLocation')}
                tooltip={t(
                  homeId === null
                    ? 'travel.starMap.myLocationNone'
                    : 'travel.starMap.myLocationHint'
                )}
                openOnTap={homeId === null}
                aria-disabled={homeId === null}
                onClick={goToMyLocation}
              />
            )}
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
            <Tooltip
              content={t(
                model.regionView ? 'travel.starMap.fitRegionHint' : 'travel.starMap.fitHint'
              )}
            >
              <Button
                size="sm"
                onClick={() => {
                  userMove.current?.();
                  if (turning) animatePose(OPEN_POSE, () => fly(homeIntent));
                  else fly(homeIntent);
                }}
              >
                {t('travel.starMap.fit')}
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>
      {footer}
    </StarMapContext.Provider>
  );
}
