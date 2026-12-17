import { blitPlan, CACHE_MARGIN_PX, type BlitPlan } from '@/engine/starMap/blitPlan';
import { toScreen, type Camera, type Size } from '@/engine/starMap/camera';
import type { LabelBox } from '@/engine/starMap/hitTest';
import type { StarMapModel } from '@/engine/starMap/model';
import { MAP_BG, markScale, TEXT, TEXT_DIM } from './canvasKit';
import type { PreparedLayer } from './mapBake';
import { drawLabels } from './mapLabels';
import { drawStatic } from './mapStatic';
import type { MapView, OverlayFrame } from './overlays/types';

const RING_RADIUS = 11;

const CULL_PX = 40;
const SELECTION_DIM = 0.45;
const FOCUS_DIM = 0.18;

export interface FrameState {
  model: StarMapModel;
  layer: PreparedLayer;
  size: Size;
  dpr: number;
  camera: Camera;
  selectedId: number | null;
  hoverId: number | null;
  overlays: readonly OverlayFrame[];
  depth: DepthFrame | null;
  controls: { x: number; y: number; w: number; h: number } | null;
}

export interface DepthFrame {
  band: Uint8Array;
  alpha: readonly number[];
  size: readonly number[];
  sideOn: boolean;
  slide: number;
}

export interface Projection {
  sx: Float32Array;
  sy: Float32Array;
  visible: number[];
}

export interface Bright {
  focus: ReadonlySet<number> | null;
  bright: ReadonlySet<number> | null;
  dimAlpha: number;
}

export interface StaticCache {
  canvas: HTMLCanvasElement;
  camera: Camera;
  key: readonly unknown[];
  lastDepth: DepthFrame | null;
}

export function mapView(ctx: CanvasRenderingContext2D, st: FrameState): MapView {
  const { camera: cam, model } = st;
  return {
    ctx,
    size: st.size,
    camera: cam,
    model,
    selectedId: st.selectedId,
    toScreen: (id) => {
      const s = model.byId.get(id);
      return s ? toScreen(cam, s) : null;
    },
    figureOf: (id) => {
      const i = model.indexOf.get(id);
      return i === undefined ? null : (st.layer.figures[i] ?? null);
    },
    dotOf: (id) => {
      const i = model.indexOf.get(id);
      return i === undefined ? null : (st.layer.styles[i] ?? null);
    },
  };
}

function project(st: FrameState): Projection {
  const { model, size, camera: cam } = st;
  const n = model.systems.length;
  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  const visible: number[] = [];
  for (let i = 0; i < n; i++) {
    const { x, y } = toScreen(cam, model.systems[i]);
    sx[i] = x;
    sy[i] = y;
    if (x > -CULL_PX && x < size.width + CULL_PX && y > -CULL_PX && y < size.height + CULL_PX)
      visible.push(i);
  }
  return { sx, sy, visible };
}

function brightSet(st: FrameState): Bright {
  const focus = st.overlays.find((o) => o.focusIds)?.focusIds ?? null;
  const near =
    st.selectedId === null
      ? null
      : new Set([st.selectedId, ...(st.model.neighbours.get(st.selectedId) ?? [])]);
  return { focus, bright: focus ?? near, dimAlpha: focus ? FOCUS_DIM : SELECTION_DIM };
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  slot: { current: StaticCache | null },
  interacting: boolean
): { plan: BlitPlan | 'moving'; regionLabels: LabelBox[] } {
  const { size, camera: cam, dpr } = st;
  const m = CACHE_MARGIN_PX;
  const key = [
    st.model,
    st.layer,
    size.width,
    size.height,
    dpr,
    st.selectedId,
    st.overlays,
    st.depth,
  ];
  const bright = brightSet(st);
  if (interacting && slot.current && st.depth && slot.current.lastDepth !== st.depth) {
    slot.current.lastDepth = st.depth;
    const proj = project(st);
    drawStatic(ctx, st, proj, mapView(ctx, st), bright, true);
    return { plan: 'moving', regionLabels: drawDynamic(ctx, st, proj, bright.focus) };
  }
  const plan = blitPlan(slot.current, cam, key, interacting);
  if (plan === 'rebuild') {
    const canvas = slot.current?.canvas ?? document.createElement('canvas');
    const width = size.width + 2 * m;
    const height = size.height + 2 * m;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const inner: FrameState = {
      ...st,
      size: { width, height },
      camera: { x: cam.x + m, y: cam.y + m, z: cam.z },
    };
    const g = canvas.getContext('2d')!;
    drawStatic(g, inner, project(inner), mapView(g, inner), bright);
    slot.current = { canvas, camera: cam, key, lastDepth: st.depth };
  }
  const cache = slot.current!;
  const c0 = cache.camera;
  const k = cam.z / c0.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.imageSmoothingEnabled = k === 1;
  ctx.drawImage(
    cache.canvas,
    (-c0.x - m) * k + cam.x,
    (-c0.y - m) * k + cam.y,
    (size.width + 2 * m) * k,
    (size.height + 2 * m) * k
  );
  ctx.imageSmoothingEnabled = true;
  return { plan, regionLabels: drawDynamic(ctx, st, project(st), bright.focus) };
}

function drawDynamic(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  proj: Projection,
  focus: ReadonlySet<number> | null
): LabelBox[] {
  const { model } = st;
  const { sx, sy } = proj;
  const ring = (i: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(sx[i], sy[i], RING_RADIUS * markScale(st), 0, Math.PI * 2);
    ctx.stroke();
  };
  ctx.globalAlpha = 1;
  if (st.selectedId !== null && model.indexOf.has(st.selectedId)) {
    const i = model.indexOf.get(st.selectedId)!;
    ctx.strokeStyle = 'rgba(222,231,238,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const id of model.neighbours.get(st.selectedId) ?? []) {
      const j = model.indexOf.get(id)!;
      ctx.moveTo(sx[i], sy[i]);
      ctx.lineTo(sx[j], sy[j]);
    }
    ctx.stroke();
    ring(i, TEXT, 2);
  }
  if (st.hoverId !== null && st.hoverId !== st.selectedId && model.indexOf.has(st.hoverId)) {
    ring(model.indexOf.get(st.hoverId)!, TEXT_DIM, 1.5);
  }

  const view = mapView(ctx, st);
  for (const overlay of st.overlays) {
    if (!overlay.draw) continue;
    ctx.save();
    overlay.draw(view);
    ctx.restore();
  }

  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = MAP_BG;
  ctx.textBaseline = 'middle';
  const regionLabels = drawLabels(ctx, st, proj, focus);
  ctx.globalAlpha = 1;
  return regionLabels;
}
