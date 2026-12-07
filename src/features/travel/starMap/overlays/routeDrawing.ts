import { MAP_BG, mapFont } from '../canvasKit';

export const ROUTE_COLOR = '#57c7f4';
export const HOLE_COLOR = '#d8beff';
export const CHEVRON_COLOR = 'rgba(255, 255, 255, 0.92)';
const CASING_WIDTH = 10;
const LINE_WIDTH = 5;
const CHEVRON_SPACING = 64;
const STOP_RADIUS = 9;
export const STOP_LABEL_GAP = STOP_RADIUS - 3;

type Point = readonly [number, number];

export interface ChevronMark {
  x: number;
  y: number;
  angle: number;
}

export function chevronMarks(pts: readonly Point[], spacing = CHEVRON_SPACING): ChevronMark[] {
  const marks: ChevronMark[] = [];
  let next = spacing / 2;
  let travelled = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    const angle = Math.atan2(by - ay, bx - ax);
    while (len > 0 && next <= travelled + len) {
      const d = next - travelled;
      marks.push({ x: ax + ((bx - ax) * d) / len, y: ay + ((by - ay) * d) / len, angle });
      next += spacing;
    }
    travelled += len;
  }
  return marks;
}

function strokePath(ctx: CanvasRenderingContext2D, pts: readonly Point[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
}

export function drawRoadCasing(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = MAP_BG;
  ctx.lineWidth = CASING_WIDTH;
  strokePath(ctx, pts);
}

export function drawRoadLine(
  ctx: CanvasRenderingContext2D,
  pts: readonly Point[],
  color = ROUTE_COLOR,
  dash: readonly number[] = []
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = LINE_WIDTH;
  ctx.setLineDash(dash);
  strokePath(ctx, pts);
  ctx.setLineDash([]);
}

export function drawChevrons(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  ctx.strokeStyle = CHEVRON_COLOR;
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  for (const { x, y, angle } of chevronMarks(pts)) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const at = (u: number, v: number): Point => [x + u * cos - v * sin, y + u * sin + v * cos];
    ctx.beginPath();
    ctx.moveTo(...at(-2.5, -3.5));
    ctx.lineTo(...at(2, 0));
    ctx.lineTo(...at(-2.5, 3.5));
    ctx.stroke();
  }
}

export function drawRoute(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  drawRoadCasing(ctx, pts);
  drawRoadLine(ctx, pts);
  drawChevrons(ctx, pts);
}

export function drawStopDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  scale = 1,
  color = ROUTE_COLOR
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = MAP_BG;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, STOP_RADIUS * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = MAP_BG;
  ctx.font = mapFont('700 10px');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.5);
}

export const JUMP_DASH: readonly number[] = [2, 7];
