import { clamp } from '@/engine/math';
import { toScreen } from '@/engine/starMap/camera';
import type { EdgeKind } from '@/engine/starMap/model';
import { circlesPath, MAP_BG, SLATE, TEXT } from './canvasKit';
import { GLOW_CORE, overBackground, REGION_RADIUS, softSprite } from './mapBake';
import type { MapView } from './overlays/types';
import type { Bright, FrameState, Projection } from './starMapRender';

const CLOUD_FULL_Z = 0.1;
const CLOUD_GONE_Z = 0.22;
const DETAIL_Z = 0.5;
const REGION_BITMAP_MAX_Z = 0.3;
const REGION_MAX_PX = 40;
const EDGE_STYLE: Record<EdgeKind, { color: string; width: number }> = {
  long: { color: 'rgba(126,156,253,0.10)', width: 1 },
  region: { color: 'rgba(126,156,253,0.30)', width: 1 },
  cross: { color: 'rgba(88,108,134,0.55)', width: 1 },
  inner: { color: 'rgba(58,70,86,0.55)', width: 0.8 },
};
const EDGE_ORDER: EdgeKind[] = ['long', 'region', 'cross', 'inner'];

export function drawStatic(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  proj: Projection,
  view: MapView,
  { bright, dimAlpha }: Bright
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

  if (cam.z < REGION_BITMAP_MAX_Z) {
    ctx.globalAlpha = layer.regionAlpha;
    ctx.drawImage(layer.regions, cam.x, cam.y, worldPx, worldPx);
  } else {
    const r = Math.min(REGION_MAX_PX, REGION_RADIUS * cam.z);
    const byTint = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      if (sx[i] < -r || sx[i] > width + r || sy[i] < -r || sy[i] > height + r) continue;
      const tint = layer.regionTints.get(systems[i].regionId);
      if (!tint) continue;
      const members = byTint.get(tint);
      if (members) members.push(i);
      else byTint.set(tint, [i]);
    }
    for (const [tint, members] of byTint) {
      ctx.fillStyle = overBackground(tint, layer.regionAlpha);
      ctx.beginPath();
      circlesPath(ctx, members.map(at), r);
      ctx.fill();
    }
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

  const cloud = layer.cloud
    ? clamp((CLOUD_GONE_Z - cam.z) / (CLOUD_GONE_Z - CLOUD_FULL_Z), 0, 1)
    : 0;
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

  const zoomScale = clamp(cam.z * 2, 0.7, 1.6);
  const radius = (r: number) => Math.max(1.5, r * zoomScale);
  const dotAlpha = 1 - 0.85 * cloud;
  const inView = new Uint8Array(n);
  for (const i of visible) inView[i] = 1;

  const drawDots = (only: ((i: number) => boolean) | null, alpha: number) => {
    const shown = (i: number) => inView[i] === 1 && (!only || only(i));
    ctx.globalAlpha = alpha * dotAlpha;
    if (cloud === 0) {
      for (const i of layer.glowing) {
        if (!shown(i)) continue;
        const st2 = layer.styles[i];
        const g = radius(st2.r) * 4;
        ctx.drawImage(softSprite(st2.fill!, GLOW_CORE), sx[i] - g, sy[i] - g, g * 2, g * 2);
      }
    }
    for (const group of layer.groups) {
      ctx.fillStyle = group.fill;
      ctx.beginPath();
      circlesPath(ctx, group.members.filter(shown).map(at), radius(group.r));
      ctx.fill();
    }
    for (const i of layer.ringed) {
      if (!shown(i)) continue;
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
    ctx.strokeStyle = hub ? TEXT : SLATE;
    ctx.beginPath();
    ctx.arc(sx[i], sy[i], radius(layer.styles[i].r) + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}
