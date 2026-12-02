import type { Camera, Size } from '@/engine/starMap/camera';
import {
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from '@/engine/starMap/labels';
import type { EdgeKind, MapSystem, StarMapModel } from '@/engine/starMap/model';
import type { DotStyle, LayerData, MapLayer } from './layers/types';
import type { MapView, OverlayFrame } from './overlays/types';

export const MAP_BG = '#0a0e14';
const FALLBACK_FONT = 'system-ui, sans-serif';
let fontFamily: string | null = null;

export function mapFont(spec: string): string {
  fontFamily ??=
    getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() ||
    FALLBACK_FONT;
  return `${spec} ${fontFamily}`;
}
const NAME_STRONG = '#dee7ee';
const NAME_DIM = '#95a3b4';
const RING_HUB = '#dee7ee';
const RING_STATION = '#586c86';
const SELECTED = '#dee7ee';
const CLOUD_FULL_Z = 0.1;
const CLOUD_GONE_Z = 0.22;
const DETAIL_Z = 0.5;
const CULL_PX = 40;
const CLOUD_PX = 1024;
const REGION_PX = 2048;
const REGION_RADIUS = 60;
const REGION_TONES = ['#8ea0b8', '#a3b3c7', '#7d8ea6'];
const NEUTRAL_REGION_ALPHA = 0.06;
const TINTED_REGION_ALPHA = 0.22;
const SELECTION_DIM = 0.45;
const FOCUS_DIM = 0.18;
const EDGE_STYLE: Record<EdgeKind, { color: string; width: number }> = {
  long: { color: 'rgba(126,156,253,0.10)', width: 1 },
  region: { color: 'rgba(126,156,253,0.30)', width: 1 },
  cross: { color: 'rgba(88,108,134,0.55)', width: 1 },
  inner: { color: 'rgba(58,70,86,0.55)', width: 0.8 },
};
const EDGE_ORDER: EdgeKind[] = ['long', 'region', 'cross', 'inner'];

export interface PreparedLayer {
  styles: readonly DotStyle[];
  groups: readonly { fill: string; r: number; members: readonly number[] }[];
  ringed: readonly number[];
  glowing: readonly number[];
  figures: readonly ({ text: string; color?: string } | null)[];
  cloud: HTMLCanvasElement | null;
  regions: HTMLCanvasElement;
  regionTints: ReadonlyMap<number, string>;
  regionAlpha: number;
}

function offscreen(px: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  return [canvas, canvas.getContext('2d')!];
}

const sprites = new Map<string, HTMLCanvasElement>();

function softSprite(color: string, core: number): HTMLCanvasElement {
  const key = `${color}|${core}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const [canvas, g] = offscreen(64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `${color}${core.toString(16).padStart(2, '0')}`);
  grad.addColorStop(0.5, `${color}40`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  sprites.set(key, canvas);
  return canvas;
}

const CLOUD_CORE = 0xa6;
const GLOW_CORE = 0xcc;

function bakeCloud(model: StarMapModel, layer: MapLayer, data: LayerData<unknown>) {
  if (!layer.heat) return null;
  const [canvas, g] = offscreen(CLOUD_PX);
  const k = CLOUD_PX / model.size;
  for (const s of model.systems) {
    const spot = layer.heat(s, data.values.get(s.id));
    if (!spot) continue;
    const r = 6 + spot.step * 1.6;
    g.drawImage(softSprite(spot.color, CLOUD_CORE), s.x * k - r, s.y * k - r, r * 2, r * 2);
  }
  return canvas;
}

const neutralTints = new WeakMap<StarMapModel, ReadonlyMap<number, string>>();

function neutralTint(model: StarMapModel): ReadonlyMap<number, string> {
  let tints = neutralTints.get(model);
  if (!tints) {
    tints = new Map(model.regions.map((r, i) => [r.id, REGION_TONES[i % REGION_TONES.length]]));
    neutralTints.set(model, tints);
  }
  return tints;
}

const REGION_BITMAP_MAX_Z = 0.3;
const REGION_MAX_PX = 40;
const premixed = new Map<string, string>();

function overBackground(color: string, alpha: number): string {
  const key = `${color}|${alpha}`;
  let out = premixed.get(key);
  if (!out) {
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    out = `rgb(${[1, 3, 5].map((i) => Math.round(channel(MAP_BG, i) + (channel(color, i) - channel(MAP_BG, i)) * alpha)).join(',')})`;
    premixed.set(key, out);
  }
  return out;
}

const regionBitmaps = new WeakMap<ReadonlyMap<number, string>, HTMLCanvasElement>();

function bakeRegions(model: StarMapModel, tints: ReadonlyMap<number, string>) {
  const cached = regionBitmaps.get(tints);
  if (cached) return cached;
  const [canvas, g] = offscreen(REGION_PX);
  const k = REGION_PX / model.size;
  const byTint = new Map<string, MapSystem[]>();
  for (const s of model.systems) {
    const tint = tints.get(s.regionId);
    if (tint) byTint.set(tint, [...(byTint.get(tint) ?? []), s]);
  }
  for (const [tint, members] of byTint) {
    g.fillStyle = tint;
    g.beginPath();
    for (const s of members) {
      g.moveTo(s.x * k + REGION_RADIUS * k, s.y * k);
      g.arc(s.x * k, s.y * k, REGION_RADIUS * k, 0, Math.PI * 2);
    }
    g.fill();
  }
  regionBitmaps.set(tints, canvas);
  return canvas;
}

export function prepareLayer(
  model: StarMapModel,
  layer: MapLayer,
  data: LayerData<unknown>
): PreparedLayer {
  const styles = model.systems.map((s) => layer.dot(s, data.values.get(s.id)));
  const groups = new Map<string, { fill: string; r: number; members: number[] }>();
  styles.forEach((st, i) => {
    if (!st.fill) return;
    const key = `${st.fill}|${st.r}`;
    const group = groups.get(key) ?? { fill: st.fill, r: st.r, members: [] };
    group.members.push(i);
    groups.set(key, group);
  });
  const tinted = layer.regionTint?.(data, model.systems);
  return {
    styles,
    groups: [...groups.values()],
    ringed: styles.flatMap((st, i) => (st.ring ? [i] : [])),
    glowing: styles.flatMap((st, i) => (st.glow && st.fill ? [i] : [])),
    figures: model.systems.map((s) => layer.figure?.(s, data.values.get(s.id)) ?? null),
    cloud: bakeCloud(model, layer, data),
    regions: bakeRegions(model, tinted ?? neutralTint(model)),
    regionTints: tinted ?? neutralTint(model),
    regionAlpha: tinted ? TINTED_REGION_ALPHA : NEUTRAL_REGION_ALPHA,
  };
}

const widths = new Map<string, number>();

function textWidth(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    ctx.font = font;
    w = ctx.measureText(text).width;
    widths.set(key, w);
  }
  return w;
}

function halo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string) {
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export interface FrameState {
  model: StarMapModel;
  layer: PreparedLayer;
  size: Size;
  dpr: number;
  camera: Camera;
  selectedId: number | null;
  hoverId: number | null;
  overlays: readonly OverlayFrame[];
  hubIds: ReadonlySet<number>;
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
      return s ? { x: s.x * cam.z + cam.x, y: s.y * cam.z + cam.y } : null;
    },
  };
}

interface Projection {
  sx: Float32Array;
  sy: Float32Array;
  visible: number[];
}

function project(st: FrameState): Projection {
  const { model, size, camera: cam } = st;
  const n = model.systems.length;
  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  const visible: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = model.systems[i].x * cam.z + cam.x;
    const y = model.systems[i].y * cam.z + cam.y;
    sx[i] = x;
    sy[i] = y;
    if (x > -CULL_PX && x < size.width + CULL_PX && y > -CULL_PX && y < size.height + CULL_PX)
      visible.push(i);
  }
  return { sx, sy, visible };
}

export interface StaticCache {
  canvas: HTMLCanvasElement;
  camera: Camera;
  key: readonly unknown[];
}

export const CACHE_MARGIN_PX = 200;
const MAX_SCALED_BLIT = 3;

function brightSet(st: FrameState) {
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
): 'exact' | 'scaled' {
  const { size, camera: cam, dpr } = st;
  const m = CACHE_MARGIN_PX;
  const key = [st.model, st.layer, size.width, size.height, dpr, st.selectedId, st.overlays];
  const cached = slot.current;
  const keyOk = cached !== null && key.every((k, i) => k === cached.key[i]);
  const ratio = cached ? cam.z / cached.camera.z : 0;
  let mode: 'exact' | 'scaled' = 'exact';
  let cache = cached;
  const panOnly =
    keyOk &&
    ratio === 1 &&
    Math.abs(cam.x - cached.camera.x) <= m &&
    Math.abs(cam.y - cached.camera.y) <= m;
  if (!panOnly) {
    if (keyOk && interacting && ratio <= MAX_SCALED_BLIT && ratio >= 1 / MAX_SCALED_BLIT) {
      mode = 'scaled';
    } else {
      const canvas = cached?.canvas ?? document.createElement('canvas');
      const width = size.width + 2 * m;
      const height = size.height + 2 * m;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const inner: FrameState = {
        ...st,
        size: { width, height },
        camera: { x: cam.x + m, y: cam.y + m, z: cam.z },
      };
      drawStatic(canvas.getContext('2d')!, inner, project(inner));
      cache = { canvas, camera: cam, key };
      slot.current = cache;
    }
  }
  const c0 = cache!.camera;
  const k = cam.z / c0.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.imageSmoothingEnabled = k === 1;
  ctx.drawImage(
    cache!.canvas,
    (-c0.x - m) * k + cam.x,
    (-c0.y - m) * k + cam.y,
    (size.width + 2 * m) * k,
    (size.height + 2 * m) * k
  );
  ctx.imageSmoothingEnabled = true;
  drawDynamic(ctx, st, project(st));
  return mode;
}

function drawStatic(ctx: CanvasRenderingContext2D, st: FrameState, proj: Projection): void {
  const { model, layer, size, camera: cam } = st;
  const { width, height } = size;
  const systems = model.systems;
  const { sx, sy, visible } = proj;
  const n = systems.length;
  ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, width, height);
  const worldPx = model.size * cam.z;

  if (cam.z < REGION_BITMAP_MAX_Z) {
    ctx.globalAlpha = layer.regionAlpha;
    ctx.drawImage(layer.regions, cam.x, cam.y, worldPx, worldPx);
  } else {
    const r = Math.min(REGION_MAX_PX, REGION_RADIUS * cam.z);
    const byTint = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      if (sx[i] < -r || sx[i] > width + r || sy[i] < -r || sy[i] > height + r) continue;
      const tint = layer.regionTints.get(systems[i].regionId);
      if (tint) byTint.set(tint, [...(byTint.get(tint) ?? []), i]);
    }
    for (const [tint, members] of byTint) {
      ctx.fillStyle = overBackground(tint, layer.regionAlpha);
      ctx.beginPath();
      for (const i of members) {
        ctx.moveTo(sx[i] + r, sy[i]);
        ctx.arc(sx[i], sy[i], r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  const { bright, dimAlpha } = brightSet(st);

  ctx.globalAlpha = bright ? 0.55 : 1;
  for (const kind of EDGE_ORDER) {
    ctx.strokeStyle = EDGE_STYLE[kind].color;
    ctx.lineWidth = EDGE_STYLE[kind].width;
    ctx.beginPath();
    for (const e of model.edges) {
      if (e.kind !== kind) continue;
      const ax = e.a.x * cam.z + cam.x;
      const ay = e.a.y * cam.z + cam.y;
      const bx = e.b.x * cam.z + cam.x;
      const by = e.b.y * cam.z + cam.y;
      if (
        (ax < 0 && bx < 0) ||
        (ax > width && bx > width) ||
        (ay < 0 && by < 0) ||
        (ay > height && by > height)
      )
        continue;
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }

  const cloud = layer.cloud
    ? Math.min(1, Math.max(0, (CLOUD_GONE_Z - cam.z) / (CLOUD_GONE_Z - CLOUD_FULL_Z)))
    : 0;
  if (cloud > 0 && layer.cloud) {
    ctx.globalAlpha = cloud;
    ctx.drawImage(layer.cloud, cam.x, cam.y, worldPx, worldPx);
  }

  const view = mapView(ctx, st);
  for (const overlay of st.overlays) {
    if (!overlay.drawUnder) continue;
    ctx.save();
    overlay.drawUnder(view);
    ctx.restore();
  }

  const zoomScale = Math.min(1.6, Math.max(0.7, cam.z * 2));
  const radius = (r: number) => Math.max(1.5, r * zoomScale);
  const dotAlpha = 1 - 0.85 * cloud;
  const inView = new Uint8Array(n);
  for (const i of visible) inView[i] = 1;

  const drawDots = (only: ((i: number) => boolean) | null, alpha: number) => {
    ctx.globalAlpha = alpha * dotAlpha;
    if (cloud === 0) {
      for (const i of layer.glowing) {
        if (!inView[i] || (only && !only(i))) continue;
        const st2 = layer.styles[i];
        const g = radius(st2.r) * 4;
        ctx.drawImage(softSprite(st2.fill!, GLOW_CORE), sx[i] - g, sy[i] - g, g * 2, g * 2);
      }
    }
    for (const group of layer.groups) {
      const r = radius(group.r);
      ctx.fillStyle = group.fill;
      ctx.beginPath();
      for (const i of group.members) {
        if (!inView[i] || (only && !only(i))) continue;
        ctx.moveTo(sx[i] + r, sy[i]);
        ctx.arc(sx[i], sy[i], r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for (const i of layer.ringed) {
      if (!inView[i] || (only && !only(i))) continue;
      const style = layer.styles[i];
      const r = radius(style.r);
      ctx.strokeStyle = style.ring!;
      ctx.lineWidth = style.fill ? 1.5 : 1;
      ctx.beginPath();
      ctx.arc(
        sx[i],
        sy[i],
        style.fill ? r + 2.5 : r,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (style.arc ?? 1)
      );
      ctx.stroke();
    }
  };
  if (bright) {
    drawDots(null, dimAlpha);
    drawDots((i) => bright.has(systems[i].id), 1);
  } else drawDots(null, 1);

  ctx.globalAlpha = 1;
  const detail = cam.z >= DETAIL_Z;
  ctx.lineWidth = 1;
  for (const i of visible) {
    const id = systems[i].id;
    const hub = st.hubIds.has(id);
    if (layer.styles[i].ring || !(hub || (detail && model.stationSystemIds.has(id)))) continue;
    ctx.globalAlpha = bright && !bright.has(id) ? dimAlpha : 1;
    ctx.strokeStyle = hub ? RING_HUB : RING_STATION;
    ctx.beginPath();
    ctx.arc(sx[i], sy[i], radius(layer.styles[i].r) + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDynamic(ctx: CanvasRenderingContext2D, st: FrameState, proj: Projection): void {
  const { model } = st;
  const { sx, sy, visible } = proj;
  const { focus } = brightSet(st);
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
    ctx.strokeStyle = SELECTED;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx[i], sy[i], 11, 0, Math.PI * 2);
    ctx.stroke();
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
  drawLabels(ctx, st, { sx, sy, visible, focus });
  ctx.globalAlpha = 1;
}

const REGION_EDGE_PX = 4;
const ZOOM_STACK = { w: 66, h: 136 };

function regionCandidates(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  font: string,
  fontPx: number
) {
  const { camera: cam, size } = st;
  const out: (LabelCandidate & { text: string })[] = [];
  const height = fontPx + 4;
  for (const r of st.model.regions) {
    const x = r.x * cam.z + cam.x;
    const y = r.y * cam.z + cam.y;
    if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
    const text = r.name.toUpperCase();
    const w = textWidth(ctx, font, text);
    if (w + 2 * REGION_EDGE_PX > size.width) continue;
    out.push({
      id: r.id,
      x: Math.min(Math.max(x - w / 2, REGION_EDGE_PX), size.width - w - REGION_EDGE_PX),
      y: Math.min(Math.max(y, height / 2), size.height - height / 2),
      width: w,
      strong: false,
      height,
      text,
    });
  }
  return out;
}

function drawLabels(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  frame: {
    sx: Float32Array;
    sy: Float32Array;
    visible: readonly number[];
    focus: ReadonlySet<number> | null;
  }
) {
  const { model, layer } = st;
  const systems = model.systems;
  const rank = new Map<number, number>();
  const mark = (id: number | null, r: number) => {
    if (id !== null && !rank.has(id)) rank.set(id, r);
  };
  const gap = new Map<number, number>();
  const notes = new Map<number, string>();
  mark(st.selectedId, 0);
  for (const o of st.overlays) {
    for (const id of o.labelIds ?? []) {
      mark(id, 1);
      if (o.labelGap) gap.set(id, Math.max(gap.get(id) ?? 0, o.labelGap));
    }
    for (const [id, note] of o.labelNotes ?? []) notes.set(id, note);
  }
  const nameOf = (s: MapSystem) => {
    const note = notes.get(s.id);
    return note ? `${s.name} · ${note}` : s.name;
  };
  if (st.selectedId !== null)
    for (const id of model.neighbours.get(st.selectedId) ?? []) mark(id, 2);
  mark(st.hoverId, 2);
  const strongFont = mapFont('600 11px');
  const plainFont = mapFont('11px');
  const regionPx = Math.round(Math.min(22, st.size.width / 28, Math.max(11, st.camera.z * 200)));
  const regionFont = mapFont(`500 ${regionPx}px`);
  const zoomIds = new Set(st.overlays.flatMap((o) => [...(o.zoomLabelIds ?? [])]));
  const onScreen = frame.visible.filter(
    (i) =>
      frame.sx[i] >= 0 &&
      frame.sx[i] <= st.size.width &&
      frame.sy[i] >= 0 &&
      frame.sy[i] <= st.size.height
  ).length;
  const room = roomForNames(onScreen, st.size);
  const { important, rest } = labelOrder(
    frame.visible.map((i) => systems[i].id),
    rank,
    zoomIds,
    room
  );
  const systemCandidate = (id: number): LabelCandidate => {
    const i = model.indexOf.get(id)!;
    const s = systems[i];
    const strong = rank.has(s.id);
    const font = strong ? strongFont : plainFont;
    const fig = layer.figures[i];
    return {
      id: s.id,
      x: frame.sx[i] + 8 + (gap.get(s.id) ?? 0),
      y: frame.sy[i],
      width: textWidth(ctx, font, nameOf(s)) + (fig ? textWidth(ctx, font, fig.text) + 4 : 0),
      strong,
    };
  };
  const regions = room ? [] : regionCandidates(ctx, st, regionFont, regionPx);
  const regionText = new Map(regions.map((r) => [r.id, r.text]));
  const zoomStack = {
    x: st.size.width - ZOOM_STACK.w,
    y: st.size.height - ZOOM_STACK.h,
    w: ZOOM_STACK.w,
    h: ZOOM_STACK.h,
  };
  const placed = placeLabels(
    [...important.map(systemCandidate), ...regions, ...rest.map(systemCandidate)],
    [zoomStack]
  );
  for (const p of placed) {
    const region = regionText.get(p.id);
    if (region !== undefined) {
      ctx.font = regionFont;
      ctx.textAlign = 'left';
      ctx.globalAlpha = 0.16;
      halo(ctx, region, p.x, p.y, NAME_DIM);
      continue;
    }
    const i = model.indexOf.get(p.id)!;
    const s = systems[i];
    const strong = rank.has(s.id);
    const font = strong ? strongFont : plainFont;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.globalAlpha = frame.focus && !frame.focus.has(s.id) ? 0.3 : 1;
    const name = nameOf(s);
    halo(ctx, name, p.x, p.y, strong ? NAME_STRONG : NAME_DIM);
    const fig = layer.figures[i];
    if (fig)
      halo(ctx, fig.text, p.x + textWidth(ctx, font, name) + 4, p.y, fig.color ?? NAME_STRONG);
  }
}
