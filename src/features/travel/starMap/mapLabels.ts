import { clamp } from '@/engine/math';
import { toScreen } from '@/engine/starMap/camera';
import {
  labelMarks,
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from '@/engine/starMap/labels';
import type { LabelBox } from '@/engine/starMap/hitTest';
import type { MapSystem } from '@/engine/starMap/model';
import { dotRadius, dotScale, halo, mapFont, markScale, TEXT, TEXT_DIM } from './canvasKit';
import type { FrameState, Projection } from './starMapRender';

const REGION_EDGE_PX = 4;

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
): LabelBox[] {
  const { model, layer } = st;
  const systems = model.systems;
  const { rank, gap, notes } = labelMarks({
    selectedId: st.selectedId,
    neighbourIds: st.selectedId === null ? [] : (model.neighbours.get(st.selectedId) ?? []),
    hoverId: st.hoverId,
    sources: st.overlays,
  });
  const inDot = new Set(st.overlays.flatMap((o) => [...(o.figureInDotIds ?? [])]));
  const figureOf = (i: number) => (inDot.has(systems[i].id) ? null : layer.figures[i]);
  const nameOf = (s: MapSystem) => {
    const note = notes.get(s.id);
    return note ? `${s.name} · ${note}` : s.name;
  };
  const strongFont = mapFont('600 12px');
  const plainFont = mapFont('12px');
  const regionPx = Math.round(clamp(st.camera.z * 160, 11, Math.min(16, st.size.width / 28)));
  const regionFont = mapFont(`600 ${regionPx}px`);
  const zoomIds = new Set(st.overlays.flatMap((o) => [...(o.zoomLabelIds ?? [])]));
  const onScreen = frame.visible.filter(
    (i) =>
      frame.sx[i] >= 0 &&
      frame.sx[i] <= st.size.width &&
      frame.sy[i] >= 0 &&
      frame.sy[i] <= st.size.height
  ).length;
  const room = model.regionView || roomForNames(onScreen, st.size);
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
    const fig = figureOf(i);
    const figWidth = fig ? textWidth(ctx, font, fig.text) + 4 : 0;
    return {
      kind: 'system',
      id: s.id,
      x: frame.sx[i] + (8 + (gap.get(s.id) ?? 0)) * markScale(st),
      y: frame.sy[i],
      width: textWidth(ctx, font, nameOf(s)) + figWidth,
      shortWidth:
        notes.has(s.id) && (s.id === st.hoverId || s.id === st.selectedId)
          ? textWidth(ctx, font, s.name) + figWidth
          : undefined,
      strong,
    };
  };
  const regions = room || st.depth?.sideOn ? [] : regionCandidates(ctx, st, regionFont, regionPx);
  const scale = dotScale(st);
  const dots = room
    ? frame.visible.map((i) => {
        const r = dotRadius(layer.styles[i].r, scale);
        return { x: frame.sx[i] - r, y: frame.sy[i] - r, w: 2 * r, h: 2 * r };
      })
    : [];
  const placed = placeLabels(
    [...important.map(systemCandidate), ...regions, ...rest.map(systemCandidate)],
    st.controls ? [st.controls, ...dots] : dots
  );
  const regionBoxes: LabelBox[] = [];
  for (const p of placed) {
    ctx.textAlign = 'left';
    if (p.kind === 'region') {
      ctx.font = regionFont;
      ctx.globalAlpha = 0.6;
      halo(ctx, p.text, p.x, p.y, TEXT_DIM, st.dpr);
      const h = p.height ?? regionPx;
      regionBoxes.push({ id: p.id, x: p.x, y: p.y - h / 2, w: p.width, h });
      continue;
    }
    const i = model.indexOf.get(p.id)!;
    const s = systems[i];
    const font = p.strong ? strongFont : plainFont;
    ctx.font = font;
    ctx.globalAlpha = focus && !focus.has(s.id) ? 0.3 : 1;
    const name = p.short ? s.name : nameOf(s);
    halo(ctx, name, p.x, p.y, p.strong ? TEXT : TEXT_DIM, st.dpr);
    const fig = figureOf(i);
    if (fig)
      halo(ctx, fig.text, p.x + textWidth(ctx, font, name) + 4, p.y, fig.color ?? TEXT, st.dpr);
  }
  return regionBoxes;
}
