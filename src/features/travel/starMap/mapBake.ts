import { hexRgb } from '@/engine/starMap/countScale';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { circlesPath, MAP_BG } from './canvasKit';
import type { DotStyle, LayerData, MapLayer } from './layers/types';

const CLOUD_PX = 1024;
const REGION_PX = 2048;
export const REGION_RADIUS = 60;
const REGION_TONES = ['#8ea0b8', '#a3b3c7', '#7d8ea6'];
const NEUTRAL_REGION_ALPHA = 0.06;
const TINTED_REGION_ALPHA = 0.22;
const CLOUD_CORE = 0xa6;
export const GLOW_CORE = 0xcc;

export interface PreparedLayer {
  styles: readonly DotStyle[];
  groups: readonly { fill: string; r: number; members: readonly number[] }[];
  ringed: readonly number[];
  glowing: readonly number[];
  figures: readonly ({ text: string; color?: string } | null)[];
  cloud: HTMLCanvasElement | null;
  regions: HTMLCanvasElement | null;
  regionTints: ReadonlyMap<number, string>;
  regionAlpha: number;
}

function offscreen(px: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  return [canvas, canvas.getContext('2d')!];
}

const sprites = new Map<string, HTMLCanvasElement>();

export function softSprite(color: string, core: number): HTMLCanvasElement {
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

const premixed = new Map<string, string>();

export function overBackground(color: string, alpha: number): string {
  const key = `${color}|${alpha}`;
  let out = premixed.get(key);
  if (!out) {
    const bg = hexRgb(MAP_BG);
    const fg = hexRgb(color);
    out = `rgb(${bg.map((c, i) => Math.round(c + (fg[i] - c) * alpha)).join(',')})`;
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
    if (!tint) continue;
    const members = byTint.get(tint);
    if (members) members.push(s);
    else byTint.set(tint, [s]);
  }
  for (const [tint, members] of byTint) {
    g.fillStyle = tint;
    g.beginPath();
    circlesPath(
      g,
      members.map((s) => ({ x: s.x * k, y: s.y * k })),
      REGION_RADIUS * k
    );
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
  const tints = model.regionView ? new Map<number, string>() : (tinted ?? neutralTint(model));
  return {
    styles,
    groups: [...groups.values()],
    ringed: styles.flatMap((st, i) => (st.ring ? [i] : [])),
    glowing: styles.flatMap((st, i) => (st.glow && st.fill ? [i] : [])),
    figures: model.systems.map((s) => layer.figure?.(s, data.values.get(s.id)) ?? null),
    cloud: model.regionView ? null : bakeCloud(model, layer, data),
    regions: model.regionView ? null : bakeRegions(model, tints),
    regionTints: tints,
    regionAlpha: tinted ? TINTED_REGION_ALPHA : NEUTRAL_REGION_ALPHA,
  };
}
