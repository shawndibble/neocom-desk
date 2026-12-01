import { useGesture } from '@use-gesture/react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Button, IconButton, Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import {
  FAINT_DOT,
  INCURSION_COLORS,
  JUMP_SCALE,
  KILL_SCALE,
  NO_SOV_RING,
  NPC_SCALE,
  allianceColor,
  bucketOf,
  fwColor,
} from './starMapColors';
import { wheelZoomFactor } from '@/features/fittings/shipTree/mapCamera';
import { samplePortraitDataUri } from '@/storybook/sampleData';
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
  activityOf,
  fwOf,
  incursionRoleOf,
  neighboursOf,
  sovOf,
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

interface DotStyle {
  fill: string | null;
  r: number;
  ring?: string;
  arc?: number;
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
  const a = activityOf(s);
  if (colorBy === 'kills') {
    const { bucket, step } = bucketOf(a.shipKills + a.podKills, KILL_SCALE);
    return {
      fill: bucket.color,
      r: stepRadius(step * 2),
      ring: a.podKills > 0 ? '#ff7369' : undefined,
    };
  }
  const { bucket, step } = bucketOf(
    colorBy === 'npc' ? a.npcKills : a.jumps,
    colorBy === 'npc' ? NPC_SCALE : JUMP_SCALE
  );
  return { fill: bucket.color, r: stepRadius(step) };
}

function figureOf(s: MapSystem, colorBy: ColorBy | null): string | null {
  if (colorBy === 'security') return shownSecurity(s.security).toFixed(1);
  const a = activityOf(s);
  if (colorBy === 'kills')
    return a.shipKills + a.podKills > 0 ? String(a.shipKills + a.podKills) : null;
  if (colorBy === 'npc') return a.npcKills ? String(a.npcKills) : null;
  if (colorBy === 'jumps') return a.jumps ? String(a.jumps) : null;
  if (colorBy === 'fw') {
    const fw = fwOf(s);
    return fw ? `${fw.contested}%` : null;
  }
  return null;
}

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

const LABEL_AREA_PX = 7000;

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
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [moved, setMoved] = useState<{ key: string; cam: Camera } | null>(null);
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
  const key = `${focus}|${size.width}|${size.height}|${typeof focus === 'number' && drawerOpen}`;
  const cam: Camera | null =
    moved?.key === key
      ? moved.cam
      : size.width
        ? cameraFor(focus, trip.route, size.width, size.height, drawerOpen)
        : null;
  const setCam = (next: (c: Camera) => Camera) => {
    if (cam) setMoved({ key, cam: next(cam) });
  };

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
              setCam(() =>
                cameraFor(showTrip ? 'trip' : 'active', trip.route, size.width, size.height)
              )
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
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(0, 0, size.width, size.height);
  const sx = (s: MapSystem) => s.x * cam.z + cam.x;
  const sy = (s: MapSystem) => s.y * cam.z + cam.y;
  const onScreen = (s: MapSystem) =>
    sx(s) > -40 && sx(s) < size.width + 40 && sy(s) > -40 && sy(s) < size.height + 40;
  const visible = SYSTEMS.filter(onScreen);
  const dim = (id: number) => jd !== null && id !== jd.originId && !jd.reach.has(id);

  ctx.lineWidth = 1;
  ctx.strokeStyle = jd !== null || st.selectedId !== null ? 'rgba(42,52,66,0.55)' : '#2a3442';
  ctx.beginPath();
  for (let i = 0; i < EDGES.length; i += 2) {
    const a = SYSTEM_BY_ID.get(EDGES[i])!;
    const b = SYSTEM_BY_ID.get(EDGES[i + 1])!;
    if (!onScreen(a) && !onScreen(b)) continue;
    ctx.moveTo(sx(a), sy(a));
    ctx.lineTo(sx(b), sy(b));
  }
  ctx.stroke();

  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = '#57c7f4';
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

  if (showTrip) {
    ctx.strokeStyle = 'rgba(87,199,244,0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    st.trip.route.forEach((id, i) => {
      const s = SYSTEM_BY_ID.get(id)!;
      if (i === 0) ctx.moveTo(sx(s), sy(s));
      else ctx.lineTo(sx(s), sy(s));
    });
    ctx.stroke();
  }

  const near = new Set(
    st.selectedId === null ? [] : [st.selectedId, ...neighboursOf(st.selectedId)]
  );
  const zoomScale = Math.min(1.6, Math.max(0.7, cam.z * 2));
  for (const s of visible) {
    const style = dotStyle(s, st.colorBy);
    const r = Math.max(1.5, style.r * zoomScale);
    ctx.globalAlpha = dim(s.id) ? 0.18 : near.size && !near.has(s.id) ? 0.45 : 1;
    if (style.fill) {
      ctx.fillStyle = style.fill;
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), r, 0, Math.PI * 2);
      ctx.fill();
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
    }
  }
  ctx.globalAlpha = 1;

  if (jd) {
    const o = SYSTEM_BY_ID.get(jd.originId)!;
    ctx.strokeStyle = '#57c7f4';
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
    ctx.beginPath();
    ctx.moveTo(gx, gy - 7);
    ctx.lineTo(gx + 7, gy + 5);
    ctx.lineTo(gx - 7, gy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0a0e14';
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', gx, gy + 4);
  }
  if (showTrip) {
    ctx.textAlign = 'center';
    st.trip.stops.forEach((id, i) => {
      const s = SYSTEM_BY_ID.get(id)!;
      ctx.fillStyle = '#57c7f4';
      ctx.beginPath();
      ctx.arc(sx(s), sy(s), 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0a0e14';
      ctx.font = 'bold 10px Inter, system-ui, sans-serif';
      ctx.fillText(i === 0 ? 'S' : String(i), sx(s), sy(s) + 3.5);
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

  const roomForNames = visible.length <= (3 * size.width * size.height) / LABEL_AREA_PX;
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
    const x = sx(s) + 7;
    const base = sy(s) + (showTrip && st.trip.stops.includes(s.id) ? 12 : 0);
    const y = (strong ? [0, 13, -13, 26] : [0])
      .map((dy) => base + dy)
      .find((cy) => fits(x - 2, cy - 7, full + 4, 14));
    if (y === undefined) continue;
    ctx.globalAlpha = dim(s.id) ? 0.3 : 1;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0a0e14';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = strong ? '#dee7ee' : '#95a3b4';
    ctx.fillText(name, x, y);
    if (figure) {
      ctx.fillStyle = st.colorBy === 'security' ? securityStatusColor(s.security) : '#dee7ee';
      ctx.strokeText(figure, x + w + 4, y);
      ctx.fillText(figure, x + w + 4, y);
    }
  }
  ctx.globalAlpha = 1;

  if (!roomForNames) {
    ctx.textAlign = 'center';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    for (const r of REGION_CENTRES) {
      const x = r.x * cam.z + cam.x;
      const y = r.y * cam.z + cam.y;
      if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
      const label = r.name.toUpperCase();
      const w = ctx.measureText(label).width;
      if (!fits(x - w / 2 - 2, y - 7, w + 4, 14)) continue;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0a0e14';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = 'rgba(149,163,180,0.75)';
      ctx.fillText(label, x, y);
    }
  }
}
