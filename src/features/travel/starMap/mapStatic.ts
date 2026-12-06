import { clamp } from '@/engine/math';
import { toScreen } from '@/engine/starMap/camera';
import type { EdgeKind } from '@/engine/starMap/model';
import { circlesPath, dotRadius, dotScale, fillSquares, MAP_BG } from './canvasKit';
import { GLOW_CORE, softSprite } from './mapBake';
import type { MapView } from './overlays/types';
import type { Bright, FrameState, Projection } from './starMapRender';

const CLOUD_FULL_Z = 0.1;
const CLOUD_GONE_Z = 0.22;
const REGION_FULL_Z = 0.15;
const REGION_GONE_Z = 0.3;
const SQUARE_MAX_R = 2.5;
const EDGE_STYLE: Record<EdgeKind, { color: string; width: number }> = {
  long: { color: 'rgba(126,156,253,0.10)', width: 1 },
  region: { color: 'rgba(126,156,253,0.30)', width: 1 },
  cross: { color: 'rgba(88,108,134,0.55)', width: 1 },
  inner: { color: 'rgba(58,70,86,0.55)', width: 0.8 },
};
const EDGE_ORDER: EdgeKind[] = ['long', 'region', 'cross', 'inner'];
const zoomFade = (z: number, full: number, gone: number): number =>
  clamp((gone - z) / (gone - full), 0, 1);

export function drawStatic(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  proj: Projection,
  view: MapView,
  { bright, dimAlpha }: Bright,
  moving = false
): void {
  const { model, layer, size, camera: cam } = st;
  const { width, height } = size;
  const systems = model.systems;
  const { sx, sy, visible } = proj;
  const n = systems.length;
  const at = (i: number) => ({ x: sx[i], y: sy[i] });
  ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, width, height);
  const worldPx = model.size * cam.z;
  const flatFade = 1 - (st.depth?.slide ?? 0);

  const regionFade = flatFade * zoomFade(cam.z, REGION_FULL_Z, REGION_GONE_Z);
  if (layer.regions && regionFade > 0) {
    ctx.globalAlpha = layer.regionAlpha * regionFade;
    ctx.drawImage(layer.regions, cam.x, cam.y, worldPx, worldPx);
  }

  ctx.globalAlpha = bright ? 0.55 : 1;
  for (const kind of EDGE_ORDER) {
    ctx.strokeStyle = EDGE_STYLE[kind].color;
    ctx.lineWidth = EDGE_STYLE[kind].width;
    ctx.beginPath();
    for (const e of model.edges) {
      if (e.kind !== kind) continue;
      const { x: ax, y: ay } = toScreen(cam, e.a);
      const { x: bx, y: by } = toScreen(cam, e.b);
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

  const cloud = layer.cloud ? flatFade * zoomFade(cam.z, CLOUD_FULL_Z, CLOUD_GONE_Z) : 0;
  const glow = st.depth ? 1 - cloud : cloud === 0 ? 1 : 0;
  if (cloud > 0 && layer.cloud) {
    ctx.globalAlpha = cloud;
    ctx.drawImage(layer.cloud, cam.x, cam.y, worldPx, worldPx);
  }

  for (const overlay of st.overlays) {
    if (!overlay.drawUnder) continue;
    ctx.save();
    overlay.drawUnder(view);
    ctx.restore();
  }

  const zoomScale = dotScale(st);
  const radius = (r: number) => dotRadius(r, zoomScale);
  const dotAlpha = 1 - 0.85 * cloud;
  const inView = new Uint8Array(n);
  for (const i of visible) inView[i] = 1;

  const drawDots = (only: ((i: number) => boolean) | null, alpha: number) => {
    const shown = (i: number) => inView[i] === 1 && (!only || only(i));
    ctx.globalAlpha = alpha * dotAlpha * glow;
    if (glow > 0) {
      for (const i of layer.glowing) {
        if (!shown(i)) continue;
        const st2 = layer.styles[i];
        const g = radius(st2.r) * 4;
        ctx.drawImage(softSprite(st2.fill!, GLOW_CORE), sx[i] - g, sy[i] - g, g * 2, g * 2);
      }
    }
    const band = st.depth?.band;
    const bandAlpha = st.depth?.alpha ?? [1];
    const bandSize = st.depth?.size ?? [1];
    for (const group of layer.groups) {
      ctx.fillStyle = group.fill;
      const members = group.members.filter(shown);
      bandAlpha.forEach((a, b) => {
        ctx.globalAlpha = alpha * dotAlpha * a;
        const r = radius(group.r) * bandSize[b];
        const pts = members.filter((i) => (band?.[i] ?? 0) === b).map(at);
        if (moving && r <= SQUARE_MAX_R) {
          fillSquares(ctx, pts, r);
          return;
        }
        ctx.beginPath();
        circlesPath(ctx, pts, r);
        ctx.fill();
      });
    }
    for (const i of layer.ringed) {
      if (!shown(i)) continue;
      const style = layer.styles[i];
      const b = band?.[i] ?? 0;
      ctx.globalAlpha = alpha * dotAlpha * bandAlpha[b];
      const r = radius(style.r) * bandSize[b];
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
}
