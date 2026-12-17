import { clamp } from '@/engine/math';
import type { Camera, Size } from '@/engine/starMap/camera';

export const MAP_BG = '#0a0e14';
export const TEXT = '#dee7ee';
export const TEXT_DIM = '#95a3b4';
export const SLATE = '#586c86';
export const DANGER_COLOR = '#ff7369';
export const AREA_COLOR = '#b79cff';

const MARK_BASE_SCALE = 1.6;

interface Scene {
  camera: Camera;
}

export function dotScale({ camera }: Scene): number {
  return clamp(camera.z * 4, 0.7, 3.2);
}

export const dotRadius = (r: number, scale: number): number => Math.max(1.5, r * scale);

export function markScale(view: Scene): number {
  return Math.max(1, dotScale(view) / MARK_BASE_SCALE);
}

const FALLBACK_FONT = 'system-ui, sans-serif';
let fontFamily: string | null = null;

export function mapFont(spec: string): string {
  fontFamily ??=
    getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() ||
    FALLBACK_FONT;
  return `${spec} ${fontFamily}`;
}

export function halo(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  dpr: number
): void {
  const snappedX = Math.round(x * dpr) / dpr;
  const snappedY = Math.round(y * dpr) / dpr;
  ctx.strokeText(text, snappedX, snappedY);
  ctx.fillStyle = fill;
  ctx.fillText(text, snappedX, snappedY);
}

const EQUAL_AREA_SIDE = Math.sqrt(Math.PI);

export function fillSquares(
  ctx: CanvasRenderingContext2D,
  pts: Iterable<{ x: number; y: number }>,
  r: number
): void {
  const side = r * EQUAL_AREA_SIDE;
  for (const p of pts) ctx.fillRect(p.x - side / 2, p.y - side / 2, side, side);
}

export function circlesPath(
  ctx: CanvasRenderingContext2D,
  pts: Iterable<{ x: number; y: number }>,
  r: number
): void {
  for (const p of pts) {
    ctx.moveTo(p.x + r, p.y);
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  }
}

const RING_CULL_PX = 20;

export function strokeRings(
  view: Scene & {
    ctx: CanvasRenderingContext2D;
    size: Size;
    toScreen: (id: number) => { x: number; y: number } | null;
  },
  ids: Iterable<number>,
  radius: number
): void {
  const { ctx, size } = view;
  const inView = [...ids].flatMap((id) => {
    const p = view.toScreen(id);
    if (!p || p.x < -RING_CULL_PX || p.y < -RING_CULL_PX) return [];
    return p.x > size.width + RING_CULL_PX || p.y > size.height + RING_CULL_PX ? [] : [p];
  });
  ctx.beginPath();
  circlesPath(ctx, inView, radius * markScale(view));
  ctx.stroke();
}

export const BADGE_RADIUS = 8;
export const BADGE_MIN_SCALE = 2;
const BADGE_TEXT_PAD = 3;

export function badgeFont(): string {
  return mapFont('600 10px');
}

export function badgeRadius(ctx: CanvasRenderingContext2D, text: string | null, scale: number) {
  const textR = text ? ctx.measureText(text).width / 2 + BADGE_TEXT_PAD : 0;
  return Math.max(BADGE_RADIUS * scale, textR);
}

export function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  ring: string,
  figure: { text: string; color: string } | null
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = MAP_BG;
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (!figure) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = figure.color;
  ctx.fillText(figure.text, x, y + 0.5);
}
