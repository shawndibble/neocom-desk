import { clamp } from '@/engine/math';
import { toScreen } from '@/engine/starMap/camera';
import {
  labelMarks,
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from '@/engine/starMap/labels';
import type { MapSystem } from '@/engine/starMap/model';
import { dotScale, halo, mapFont, markScale, TEXT, TEXT_DIM } from './canvasKit';
import type { FrameState, Projection } from './starMapRender';

const REGION_EDGE_PX = 4;
const ZOOM_STACK = { w: 66, h: 136 };
const DOT_CLEARANCE = 2.5;

export interface RegionLabelBox {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

type MapLabel = LabelCandidate & ({ kind: 'system' } | { kind: 'region'; text: string });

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

function regionCandidates(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  font: string,
  fontPx: number
): MapLabel[] {
  const { camera: cam, size } = st;
  const out: MapLabel[] = [];
  const height = fontPx + 4;
  for (const r of st.model.regions) {
    const { x, y } = toScreen(cam, r);
    if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
    const text = r.name.toUpperCase();
    const w = textWidth(ctx, font, text);
    if (w + 2 * REGION_EDGE_PX > size.width) continue;
    out.push({
      kind: 'region',
      id: r.id,
      x: clamp(x - w / 2, REGION_EDGE_PX, size.width - w - REGION_EDGE_PX),
      y: clamp(y, height / 2, size.height - height / 2),
      width: w,
      strong: false,
      height,
      text,
    });
  }
  return out;
}

export function drawLabels(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  frame: Projection,
  focus: ReadonlySet<number> | null
): RegionLabelBox[] {
  const { model, layer } = st;
  const systems = model.systems;
  const { rank, gap, notes } = labelMarks({
    selectedId: st.selectedId,
    neighbourIds: st.selectedId === null ? [] : (model.neighbours.get(st.selectedId) ?? []),
    hoverId: st.hoverId,
    sources: st.overlays,
  });
  const nameOf = (s: MapSystem) => {
    const note = notes.get(s.id);
    return note ? `${s.name} · ${note}` : s.name;
  };
  const strongFont = mapFont('600 11px');
  const plainFont = mapFont('11px');
  const regionPx = Math.round(clamp(st.camera.z * 200, 11, Math.min(22, st.size.width / 28)));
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
  const systemCandidate = (id: number): MapLabel => {
    const i = model.indexOf.get(id)!;
    const s = systems[i];
    const strong = rank.has(s.id);
    const font = strong ? strongFont : plainFont;
    const fig = layer.figures[i];
    return {
      kind: 'system',
      id: s.id,
      x: frame.sx[i] + (8 + (gap.get(s.id) ?? 0)) * markScale(st),
      y: frame.sy[i],
      width: textWidth(ctx, font, nameOf(s)) + (fig ? textWidth(ctx, font, fig.text) + 4 : 0),
      strong,
    };
  };
  const regions = room ? [] : regionCandidates(ctx, st, regionFont, regionPx);
  const zoomStack = {
    x: st.size.width - ZOOM_STACK.w,
    y: st.size.height - ZOOM_STACK.h,
    w: ZOOM_STACK.w,
    h: ZOOM_STACK.h,
  };
  const clearance = DOT_CLEARANCE * dotScale(st);
  const dots =
    room || model.regionView
      ? frame.visible.map((i) => ({
          x: frame.sx[i] - clearance,
          y: frame.sy[i] - clearance,
          w: 2 * clearance,
          h: 2 * clearance,
        }))
      : [];
  const placed = placeLabels(
    [...important.map(systemCandidate), ...regions, ...rest.map(systemCandidate)],
    [zoomStack, ...dots]
  );
  const regionBoxes: RegionLabelBox[] = [];
  for (const p of placed) {
    ctx.textAlign = 'left';
    if (p.kind === 'region') {
      ctx.font = regionFont;
      ctx.globalAlpha = 0.16;
      halo(ctx, p.text, p.x, p.y, TEXT_DIM);
      const h = p.height ?? regionPx;
      regionBoxes.push({ id: p.id, x: p.x, y: p.y - h / 2, w: p.width, h });
      continue;
    }
    const i = model.indexOf.get(p.id)!;
    const s = systems[i];
    const font = p.strong ? strongFont : plainFont;
    ctx.font = font;
    ctx.globalAlpha = focus && !focus.has(s.id) ? 0.3 : 1;
    const name = nameOf(s);
    halo(ctx, name, p.x, p.y, p.strong ? TEXT : TEXT_DIM);
    const fig = layer.figures[i];
    if (fig) halo(ctx, fig.text, p.x + textWidth(ctx, font, name) + 4, p.y, fig.color ?? TEXT);
  }
  return regionBoxes;
}
