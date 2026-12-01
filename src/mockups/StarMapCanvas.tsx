import { useGesture } from '@use-gesture/react';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Button, IconButton, Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { wheelZoomFactor } from '@/features/fittings/shipTree/mapCamera';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { samplePortraitDataUri } from '@/storybook/sampleData';
import {
  FAINT_DOT,
  INCURSION_COLORS,
  JUMP_SCALE,
  KILL_SCALE,
  NO_SOV_RING,
  NPC_SCALE,
  REGION_SOV_TINT,
  allianceColor,
  bucketOf,
  fwColor,
  type Bucket,
} from './starMapColors';
import {
  ACTIVE_SYSTEM,
  BRIDGES,
  CHARACTERS,
  EDGES,
  GATE_KILLS,
  HOLES,
  REGION_CENTRES,
  SYSTEMS,
  SYSTEM_BY_ID,
  TRADE_HUBS,
  WORLD_SIZE,
  activityOf,
  fwOf,
  incursionRoleOf,
  neighboursOf,
  sovOf,
  stationsOf,
  type ColorBy,
  type JumpDrive,
  type MapSystem,
  type Trip,
} from './starMapFixtures';

export type MapFocus = 'trip' | 'active' | 'all' | number;

interface Camera {
  x: number;
  y: number;
  z: number;
}

const BG = '#0a0e14';
const ACCENT = '#57c7f4';
const FLY_MS = 350;
const CLOUD_FULL_Z = 0.1;
const CLOUD_GONE_Z = 0.22;
const DETAIL_Z = 0.5;
const LONG_EDGE = 500;
const LABEL_AREA_PX = 7000;

type CountLayer = 'kills' | 'npc' | 'jumps';
const isCount = (c: ColorBy | null): c is CountLayer =>
  c === 'kills' || c === 'npc' || c === 'jumps';

function countOf(s: MapSystem, layer: CountLayer): { value: number; scale: Bucket[] } {
  const a = activityOf(s);
  if (layer === 'kills') return { value: a.shipKills + a.podKills, scale: KILL_SCALE };
  if (layer === 'npc') return { value: a.npcKills, scale: NPC_SCALE };
  return { value: a.jumps, scale: JUMP_SCALE };
}

interface DotStyle {
  fill: string | null;
  r: number;
  ring?: string;
  arc?: number;
  glow?: boolean;
}

const stepRadius = (step: number) => 2 + step * 0.55;

function dotStyle(s: MapSystem, colorBy: ColorBy | null): DotStyle {
  if (colorBy === null) return { fill: FAINT_DOT, r: 2 };
  if (colorBy === 'security') return { fill: securityStatusColor(s.security), r: 2.5 };
  if (colorBy === 'sov') {
    const sov = sovOf(s);
    return sov ? { fill: allianceColor(sov), r: 2.5 } : { fill: null, r: 2.2, ring: NO_SOV_RING };
  }
  if (colorBy === 'fw') {
    const fw = fwOf(s);
    return fw
      ? {
          fill: fwColor(fw.faction),
          r: 3,
          ring: fwColor(fw.faction),
          arc: Math.ceil(fw.contested / 25) / 4,
        }
      : { fill: FAINT_DOT, r: 2 };
  }
  if (colorBy === 'incursions') {
    const role = incursionRoleOf(s);
    return role ? { fill: INCURSION_COLORS[role], r: 4 } : { fill: FAINT_DOT, r: 2 };
  }
  const { value, scale } = countOf(s, colorBy);
  const { bucket, step } = bucketOf(value, scale);
  return {
    fill: bucket.color,
    r: stepRadius(colorBy === 'kills' ? step * 2 : step),
    ring: colorBy === 'kills' && activityOf(s).podKills > 0 ? '#ff7369' : undefined,
    glow: step >= scale.length - 2,
  };
}

function figureOf(s: MapSystem, colorBy: ColorBy | null): string | null {
  if (colorBy === 'security') return shownSecurity(s.security).toFixed(1);
  if (isCount(colorBy)) {
    const { value } = countOf(s, colorBy);
    return value ? String(value) : null;
  }
  if (colorBy === 'fw') {
    const fw = fwOf(s);
    return fw ? `${fw.contested}%` : null;
  }
  return null;
}

const EDGE_KIND: ('inner' | 'cross' | 'region' | 'long')[] = [];
for (let i = 0; i < EDGES.length; i += 2) {
  const a = SYSTEM_BY_ID.get(EDGES[i])!;
  const b = SYSTEM_BY_ID.get(EDGES[i + 1])!;
  EDGE_KIND.push(
    a.regionId !== b.regionId
      ? Math.hypot(a.x - b.x, a.y - b.y) > LONG_EDGE
        ? 'long'
        : 'region'
      : a.constellationId !== b.constellationId
        ? 'cross'
        : 'inner'
  );
}
const EDGE_STYLE = {
  long: { color: 'rgba(126,156,253,0.10)', width: 1 },
  region: { color: 'rgba(126,156,253,0.30)', width: 1 },
  cross: { color: 'rgba(88,108,134,0.55)', width: 1 },
  inner: { color: 'rgba(58,70,86,0.55)', width: 0.8 },
} as const;

const HAS_STATION = new Set(SYSTEMS.filter((s) => stationsOf(s).length > 0).map((s) => s.id));

function boundsCamera(ids: number[], width: number, height: number, pad: number): Camera {
  const pts = ids.map((id) => SYSTEM_BY_ID.get(id)!);
  const minX = Math.min(...pts.map((p) => p.x)) - pad;
  const maxX = Math.max(...pts.map((p) => p.x)) + pad;
  const minY = Math.min(...pts.map((p) => p.y)) - pad;
  const maxY = Math.max(...pts.map((p) => p.y)) + pad;
  const z = Math.min(width / (maxX - minX), height / (maxY - minY));
  return { z, x: width / 2 - ((minX + maxX) / 2) * z, y: height / 2 - ((minY + maxY) / 2) * z };
}

function cameraFor(
  focus: MapFocus,
  route: number[],
  width: number,
  height: number,
  drawerOpen = false
): Camera {
  if (focus === 'trip' && route.length > 1) return boundsCamera(route, width, height, 120);
  if (focus === 'all') return boundsCamera([...SYSTEM_BY_ID.keys()], width, height, 80);
  const id = typeof focus === 'number' ? focus : ACTIVE_SYSTEM;
  const cam = boundsCamera([id], width, height, 260);
  return drawerOpen ? { ...cam, y: cam.y - height / 4 } : cam;
}

const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

export interface StarMapCanvasProps {
  colorBy: ColorBy | null;
  focus: MapFocus;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  trip: Trip;
  jumpDrive: JumpDrive | null;
  drawerOpen?: boolean;
  overlay?: ReactNode;
  className?: string;
}

export function StarMapCanvas({
  colorBy,
  focus,
  selectedId,
  onSelect,
  trip,
  jumpDrive,
  drawerOpen = false,
  overlay,
  className,
}: StarMapCanvasProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flight = useRef(0);
  const reduceMotion = usePrefersReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [moved, setMoved] = useState<Camera | null>(null);
  const [hoverId, setHoverId] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = viewportRef.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showTrip = trip.stops.length > 1;
  const cam: Camera | null =
    moved ??
    (size.width ? cameraFor(focus, trip.route, size.width, size.height, drawerOpen) : null);
  const setCam = (next: (c: Camera) => Camera) => {
    cancelAnimationFrame(flight.current);
    if (cam) setMoved(next(cam));
  };

  function flyTo(target: Camera) {
    if (!cam) return;
    cancelAnimationFrame(flight.current);
    if (reduceMotion) {
      flight.current = requestAnimationFrame(() => setMoved(target));
      return;
    }
    const from = cam;
    const cx = size.width / 2;
    const cy = size.height / 2;
    const fromWorld = [(cx - from.x) / from.z, (cy - from.y) / from.z];
    const toWorld = [(cx - target.x) / target.z, (cy - target.y) / target.z];
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / FLY_MS);
      const e = easeInOut(p);
      const z = from.z * (target.z / from.z) ** e;
      const wx = fromWorld[0] + (toWorld[0] - fromWorld[0]) * e;
      const wy = fromWorld[1] + (toWorld[1] - fromWorld[1]) * e;
      setMoved({ z, x: cx - wx * z, y: cy - wy * z });
      if (p < 1) flight.current = requestAnimationFrame(step);
    };
    flight.current = requestAnimationFrame(step);
  }

  const flyToFocus = useEffectEvent(() => {
    if (!cam || typeof focus !== 'number') return;
    const s = SYSTEM_BY_ID.get(focus)!;
    const z = Math.max(cam.z, boundsCamera([focus], size.width, size.height, 260).z);
    const cy = size.height / 2 - (drawerOpen ? size.height / 4 : 0);
    flyTo({ z, x: size.width / 2 - s.x * z, y: cy - s.y * z });
  });
  useEffect(() => {
    flyToFocus();
  }, [focus, drawerOpen]);
  useEffect(() => () => cancelAnimationFrame(flight.current), []);

  const minZ = size.width
    ? boundsCamera([...SYSTEM_BY_ID.keys()], size.width, size.height, 400).z
    : 0.01;
  const maxZ = size.width / 120;
  const clampZ = (z: number) => Math.min(maxZ, Math.max(minZ, z));
  const zoomAt = (factor: number, px: number, py: number) =>
    setCam((c) => {
      const z = clampZ(c.z * factor);
      return { z, x: px - ((px - c.x) * z) / c.z, y: py - ((py - c.y) * z) / c.z };
    });

  function hitTest(clientX: number, clientY: number): number | null {
    if (!cam) return null;
    const rect = viewportRef.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: number | null = null;
    let bestD = 14 * 14;
    for (const s of SYSTEMS) {
      const dx = s.x * cam.z + cam.x - px;
      const dy = s.y * cam.z + cam.y - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = s.id;
      }
    }
    return best;
  }

  useGesture(
    {
      onDrag: ({ tap, pinching, cancel, delta: [dx, dy], event }) => {
        if (pinching) return cancel();
        if (tap) {
          const e = event as PointerEvent;
          onSelect(hitTest(e.clientX, e.clientY));
          return;
        }
        setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
      },
      onMove: ({ event }) => {
        const e = event as PointerEvent;
        setHoverId(hitTest(e.clientX, e.clientY));
      },
      onWheel: ({ delta: [, dy], event }) => {
        event.preventDefault();
        if (dy === 0) return;
        const rect = viewportRef.current!.getBoundingClientRect();
        const w = event as WheelEvent;
        zoomAt(wheelZoomFactor(dy), w.clientX - rect.left, w.clientY - rect.top);
      },
      onPinch: ({ origin: [ox, oy], offset: [z], event }) => {
        event.preventDefault();
        const rect = viewportRef.current!.getBoundingClientRect();
        if (cam) zoomAt(z / cam.z, ox - rect.left, oy - rect.top);
      },
    },
    {
      target: viewportRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { scaleBounds: { min: minZ, max: maxZ }, from: () => [cam?.z ?? 1, 0] },
    }
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !cam || !size.width) return;
    const frame = requestAnimationFrame(() =>
      draw(canvas, size, cam, { colorBy, selectedId, hoverId, jumpDrive, trip })
    );
    return () => cancelAnimationFrame(frame);
  }, [cam, size, colorBy, selectedId, hoverId, jumpDrive, trip]);

  function onKeyDown(e: KeyboardEvent) {
    const step = 80;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
    } else if (e.key === '+' || e.key === '=') zoomAt(1.4, size.width / 2, size.height / 2);
    else if (e.key === '-') zoomAt(1 / 1.4, size.width / 2, size.height / 2);
  }

  return (
    <div
      ref={viewportRef}
      role="application"
      aria-label="Star Map. Arrow keys move, plus and minus zoom. Use Find a system to pick one."
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-zoom={cam?.z.toFixed(3)}
      className={`relative cursor-grab touch-none overflow-hidden rounded-xs border border-line bg-bg active:cursor-grabbing ${className ?? ''}`}
    >
      <canvas
        ref={canvasRef}
        width={Math.round(size.width * dpr())}
        height={Math.round(size.height * dpr())}
        style={{ width: size.width, height: size.height }}
        className="absolute inset-0"
      />
      {cam &&
        CHARACTERS.map((c) => {
          const s = SYSTEM_BY_ID.get(c.systemId)!;
          return (
            <img
              key={c.name}
              src={samplePortraitDataUri(c.name)}
              alt={`${c.name} in ${s.name}`}
              className={`pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-[130%] rounded-full border-2 ${c.active ? 'border-accent' : 'border-line-bright'}`}
              style={{ left: s.x * cam.z + cam.x, top: s.y * cam.z + cam.y }}
            />
          );
        })}
      {overlay}
      <div className="absolute right-2 bottom-2 flex flex-col gap-1 rounded-xs border border-line bg-panel/90 p-1">
        <IconButton
          size="md"
          icon={<Icon.ZoomIn />}
          label="Zoom in"
          onClick={() => zoomAt(1.4, size.width / 2, size.height / 2)}
        />
        <IconButton
          size="md"
          icon={<Icon.ZoomOut />}
          label="Zoom out"
          onClick={() => zoomAt(1 / 1.4, size.width / 2, size.height / 2)}
        />
        <Tooltip content={showTrip ? 'Fit the trip' : 'Centre on your Character'}>
          <Button
            size="sm"
            onClick={() =>
              flyTo(cameraFor(showTrip ? 'trip' : 'active', trip.route, size.width, size.height))
            }
          >
            Fit
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}

const dpr = () => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);

const CLOUD_PX = 1024;
const CLOUDS = new Map<CountLayer, HTMLCanvasElement>();

function sprite(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `${color}a6`);
  grad.addColorStop(0.5, `${color}40`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function cloudFor(layer: CountLayer): HTMLCanvasElement {
  const cached = CLOUDS.get(layer);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = CLOUD_PX;
  const g = c.getContext('2d')!;
  const k = CLOUD_PX / WORLD_SIZE;
  const sprites = new Map<string, HTMLCanvasElement>();
  for (const s of SYSTEMS) {
    const { value, scale } = countOf(s, layer);
    if (!value) continue;
    const { bucket, step } = bucketOf(value, scale);
    if (!sprites.has(bucket.color)) sprites.set(bucket.color, sprite(bucket.color));
    const r = 6 + step * 1.6;
    g.drawImage(sprites.get(bucket.color)!, s.x * k - r, s.y * k - r, r * 2, r * 2);
  }
  CLOUDS.set(layer, c);
  return c;
}

let shapeCanvas: HTMLCanvasElement | null = null;

function regionShapes(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  cam: Camera,
  sov: boolean
) {
  const ratio = dpr();
  shapeCanvas ??= document.createElement('canvas');
  shapeCanvas.width = Math.round(size.width * ratio);
  shapeCanvas.height = Math.round(size.height * ratio);
  const g = shapeCanvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  const r = Math.min(40, Math.max(5, 60 * cam.z));
  for (const s of SYSTEMS) {
    const x = s.x * cam.z + cam.x;
    const y = s.y * cam.z + cam.y;
    if (x < -r || x > size.width + r || y < -r || y > size.height + r) continue;
    const tint = REGION_SOV_TINT.get(s.regionId)!;
    g.fillStyle = sov ? (tint.sov ?? '#5c6b7a') : tint.neutral;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = sov ? 0.22 : 0.06;
  ctx.drawImage(shapeCanvas, 0, 0);
  ctx.restore();
}

function halo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string) {
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = BG;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function roadRoute(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [color, width] of [
    [BG, 8],
    [ACCENT, 3.5],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  ctx.strokeStyle = BG;
  ctx.lineWidth = 1.6;
  const spacing = 70;
  let carry = spacing / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    const angle = Math.atan2(by - ay, bx - ax);
    for (let d = carry; d < len; d += spacing) {
      const x = ax + ((bx - ax) * d) / len;
      const y = ay + ((by - ay) * d) / len;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(1.5, 0);
      ctx.lineTo(-2, 3);
      ctx.stroke();
      ctx.restore();
    }
    carry = len > 0 ? (carry - len) % spacing : carry;
    if (carry < 0) carry += spacing;
  }
  ctx.lineCap = 'butt';
}

interface DrawState {
  colorBy: ColorBy | null;
  selectedId: number | null;
  hoverId: number | null;
  jumpDrive: JumpDrive | null;
  trip: Trip;
}

function draw(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  cam: Camera,
  st: DrawState
) {
  const ctx = canvas.getContext('2d')!;
  const showTrip = st.trip.stops.length > 1;
  const jd = st.jumpDrive;
  const ratio = dpr();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, size.width, size.height);
  const sx = (s: MapSystem) => s.x * cam.z + cam.x;
  const sy = (s: MapSystem) => s.y * cam.z + cam.y;
  const onScreen = (s: MapSystem) =>
    sx(s) > -40 && sx(s) < size.width + 40 && sy(s) > -40 && sy(s) < size.height + 40;
  const visible = SYSTEMS.filter(onScreen);
  const dim = (id: number) => jd !== null && id !== jd.originId && !jd.reach.has(id);
  const focusDim = jd !== null || st.selectedId !== null;
  const roomForNames = visible.length <= (3 * size.width * size.height) / LABEL_AREA_PX;
  const cloud = isCount(st.colorBy)
    ? Math.min(1, Math.max(0, (CLOUD_GONE_Z - cam.z) / (CLOUD_GONE_Z - CLOUD_FULL_Z)))
    : 0;

  regionShapes(ctx, size, cam, st.colorBy === 'sov');

  if (!roomForNames) {
    const marks: [number, number, number, number][] = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const px = Math.min(22, Math.max(13, cam.z * 200));
    ctx.font = `700 ${px}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(149,163,180,0.13)';
    for (const r of REGION_CENTRES) {
      const x = r.x * cam.z + cam.x;
      const y = r.y * cam.z + cam.y;
      if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
      const label = r.name.toUpperCase();
      const w = ctx.measureText(label).width;
      const box: [number, number, number, number] = [x - w / 2, y - px / 2, w, px];
      if (
        marks.some(
          ([mx, my, mw, mh]) =>
            box[0] < mx + mw && mx < box[0] + w && box[1] < my + mh && my < box[1] + px
        )
      )
        continue;
      marks.push(box);
      ctx.fillText(label, x, y);
    }
  }

  for (const kind of ['long', 'region', 'cross', 'inner'] as const) {
    ctx.strokeStyle = EDGE_STYLE[kind].color;
    ctx.lineWidth = EDGE_STYLE[kind].width;
    ctx.globalAlpha = focusDim ? 0.55 : 1;
    ctx.beginPath();
    for (let i = 0; i < EDGES.length; i += 2) {
      if (EDGE_KIND[i / 2] !== kind) continue;
      const a = SYSTEM_BY_ID.get(EDGES[i])!;
      const b = SYSTEM_BY_ID.get(EDGES[i + 1])!;
      if (!onScreen(a) && !onScreen(b) && kind !== 'long') continue;
      ctx.moveTo(sx(a), sy(a));
      ctx.lineTo(sx(b), sy(b));
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  for (const [a, b] of BRIDGES) {
    const sa = SYSTEM_BY_ID.get(a)!;
    const sb = SYSTEM_BY_ID.get(b)!;
    ctx.beginPath();
    ctx.moveTo(sx(sa), sy(sa));
    ctx.lineTo(sx(sb), sy(sb));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (cloud > 0 && isCount(st.colorBy)) {
    ctx.globalAlpha = cloud;
    ctx.drawImage(cloudFor(st.colorBy), cam.x, cam.y, WORLD_SIZE * cam.z, WORLD_SIZE * cam.z);
    ctx.globalAlpha = 1;
  }

  if (showTrip)
    roadRoute(
      ctx,
      st.trip.route.map((id) => {
        const s = SYSTEM_BY_ID.get(id)!;
        return [sx(s), sy(s)];
      })
    );

  const near = new Set(
    st.selectedId === null ? [] : [st.selectedId, ...neighboursOf(st.selectedId)]
  );
  const zoomScale = Math.min(1.6, Math.max(0.7, cam.z * 2));
  const detail = cam.z >= DETAIL_Z;
  for (const s of visible) {
    const style = dotStyle(s, st.colorBy);
    const r = Math.max(1.5, style.r * zoomScale);
    const base = dim(s.id) ? 0.18 : near.size && !near.has(s.id) ? 0.45 : 1;
    ctx.globalAlpha = base * (1 - 0.85 * cloud);
    if (style.fill) {
      if (style.glow && cloud < 1) {
        ctx.shadowColor = style.fill;
        ctx.shadowBlur = 10;
      }
      ctx.fillStyle = style.fill;
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    if (style.ring) {
      ctx.strokeStyle = style.ring;
      ctx.lineWidth = style.fill ? 1.5 : 1;
      ctx.beginPath();
      ctx.arc(
        sx(s),
        sy(s),
        style.fill ? r + 2.5 : r,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (style.arc ?? 1)
      );
      ctx.stroke();
    } else if (TRADE_HUBS.has(s.id) || (detail && HAS_STATION.has(s.id))) {
      ctx.strokeStyle = TRADE_HUBS.has(s.id) ? '#dee7ee' : '#586c86';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  if (jd) {
    const o = SYSTEM_BY_ID.get(jd.originId)!;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    for (const id of jd.reach) {
      const s = SYSTEM_BY_ID.get(id)!;
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx(o), sy(o), 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ff7369';
  ctx.lineWidth = 2;
  for (const id of st.trip.avoided) {
    const s = SYSTEM_BY_ID.get(id)!;
    const x = sx(s);
    const y = sy(s);
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 5, y + 5);
    ctx.lineTo(x + 5, y - 5);
    ctx.stroke();
  }

  ctx.strokeStyle = '#d8beff';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 2;
  for (const h of HOLES) {
    const s = SYSTEM_BY_ID.get(h.systemId)!;
    ctx.beginPath();
    ctx.arc(sx(s), sy(s), 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (showTrip && st.trip.route.includes(GATE_KILLS.systemId)) {
    const g = SYSTEM_BY_ID.get(GATE_KILLS.systemId)!;
    const gx = sx(g) + 9;
    const gy = sy(g) - 9;
    ctx.fillStyle = '#f5b94a';
    ctx.strokeStyle = BG;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy - 7);
    ctx.lineTo(gx + 7, gy + 5);
    ctx.lineTo(gx - 7, gy + 5);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = BG;
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('!', gx, gy + 4);
  }
  if (showTrip) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    st.trip.stops.forEach((id, i) => {
      const s = SYSTEM_BY_ID.get(id)!;
      ctx.fillStyle = ACCENT;
      ctx.strokeStyle = BG;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = BG;
      ctx.font = 'bold 10px Inter, system-ui, sans-serif';
      ctx.fillText(i === 0 ? 'S' : String(i), sx(s), sy(s) + 0.5);
    });
  }

  if (st.selectedId !== null) {
    const s = SYSTEM_BY_ID.get(st.selectedId)!;
    ctx.strokeStyle = 'rgba(222,231,238,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const id of neighboursOf(st.selectedId)) {
      const n = SYSTEM_BY_ID.get(id)!;
      ctx.moveTo(sx(s), sy(s));
      ctx.lineTo(sx(n), sy(n));
    }
    ctx.stroke();
    ctx.strokeStyle = '#dee7ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx(s), sy(s), 11, 0, Math.PI * 2);
    ctx.stroke();
  }

  const always = new Set<number>([
    ...(showTrip ? st.trip.stops : []),
    ...(showTrip && st.trip.route.includes(GATE_KILLS.systemId) ? [GATE_KILLS.systemId] : []),
    ...CHARACTERS.map((c) => c.systemId),
    ...(st.selectedId !== null ? [st.selectedId, ...neighboursOf(st.selectedId)] : []),
    ...(st.hoverId !== null ? [st.hoverId] : []),
    ...(jd ? [jd.originId] : []),
    ...HOLES.map((h) => h.systemId),
  ]);
  const taken: [number, number, number, number][] = [];
  const fits = (x: number, y: number, w: number, h: number) => {
    if (taken.some(([tx, ty, tw, th]) => x < tx + tw && tx < x + w && y < ty + th && ty < y + h))
      return false;
    taken.push([x, y, w, h]);
    return true;
  };
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const rank = (id: number) => (id === st.selectedId ? 0 : st.trip.stops.includes(id) ? 1 : 2);
  const important = visible.filter((s) => always.has(s.id)).sort((a, b) => rank(a.id) - rank(b.id));
  const rest = roomForNames ? visible.filter((s) => !always.has(s.id)) : [];
  for (const s of [...important, ...rest]) {
    const strong = always.has(s.id);
    const hole = HOLES.find((h) => h.systemId === s.id);
    const name = hole ? `${s.name} · ${hole.hub}` : s.name;
    const figure = figureOf(s, st.colorBy);
    ctx.font = `${strong ? '600 ' : ''}11px Inter, system-ui, sans-serif`;
    const w = ctx.measureText(name).width;
    const full = w + (figure ? ctx.measureText(figure).width + 4 : 0);
    const x = sx(s) + 8;
    const base = sy(s) + (showTrip && st.trip.stops.includes(s.id) ? 12 : 0);
    const y = (strong ? [0, 13, -13, 26] : [0])
      .map((dy) => base + dy)
      .find((cy) => fits(x - 2, cy - 7, full + 4, 14));
    if (y === undefined) continue;
    ctx.globalAlpha = dim(s.id) ? 0.3 : 1;
    halo(ctx, name, x, y, strong ? '#dee7ee' : '#95a3b4');
    if (figure)
      halo(
        ctx,
        figure,
        x + w + 4,
        y,
        st.colorBy === 'security' ? securityStatusColor(s.security) : '#dee7ee'
      );
  }
  ctx.globalAlpha = 1;
}
