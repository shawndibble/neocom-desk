import { clamp } from '../math';
import type { MapEdge, MapRegion, MapSystem, StarMapModel } from './model';

export interface Pose {
  slide: number;
  tilt: number;
  yaw: number;
}

export const FLAT_POSE: Pose = { slide: 0, tilt: 0, yaw: 0 };
export const OPEN_POSE: Pose = { slide: 1, tilt: Math.PI / 4, yaw: 0 };
export const MAX_TILT = Math.PI / 2;
export const DEPTH_BANDS = 4;
export const SIDE_ON_TILT = (70 * Math.PI) / 180;
const TURN_PER_PX = Math.PI / 600;
const FAR_SIZE = [0.55, 0.7, 0.85, 1];
const FAR_ALPHA = [0.55, 0.7, 0.85, 1];

export interface Orbit {
  model: StarMapModel;
  flat: StarMapModel;
  points: Float32Array;
  band: Uint8Array;
  radius: number;
  regionMembers: readonly (readonly number[])[];
}

export function orbitModel(flat: StarMapModel, positions: readonly number[]): Orbit {
  const at = new Map<number, [number, number, number]>();
  for (let i = 0; i < positions.length; i += 4)
    at.set(positions[i], [positions[i + 1], positions[i + 2], positions[i + 3]]);
  const n = flat.systems.length;
  const raw = flat.systems.map((s) => at.get(s.id) ?? null);
  const known = raw.filter((p) => p !== null);
  const mid = [0, 1, 2].map((k) => known.reduce((sum, p) => sum + p[k], 0) / known.length);
  const reach = Math.max(
    1e-9,
    ...known.map(([x, y, z]) => Math.hypot(x - mid[0], y - mid[1], z - mid[2]))
  );
  const scale = flat.size / 2 / reach;
  const points = new Float32Array(n * 3);
  raw.forEach((p, i) => {
    if (!p) return;
    points[i * 3] = (p[0] - mid[0]) * scale;
    points[i * 3 + 1] = (p[1] - mid[1]) * scale;
    points[i * 3 + 2] = (p[2] - mid[2]) * scale;
  });
  const systems: MapSystem[] = flat.systems.map((s) => ({ ...s }));
  const byId = new Map(systems.map((s) => [s.id, s]));
  const edges: MapEdge[] = flat.edges.map((e) => ({
    a: byId.get(e.a.id)!,
    b: byId.get(e.b.id)!,
    kind: e.kind,
  }));
  const regions: MapRegion[] = flat.regions.map((r) => ({ ...r }));
  const regionMembers = regions.map((r) =>
    systems.flatMap((s, i) => (s.regionId === r.id ? [i] : []))
  );
  return {
    model: { ...flat, systems, byId, edges, regions, projected: true },
    flat,
    points,
    band: new Uint8Array(n).fill(DEPTH_BANDS - 1),
    radius: flat.size / 2,
    regionMembers,
  };
}

export function placeOrbit(orbit: Orbit, pose: Pose): void {
  const { model, flat, points, band, radius } = orbit;
  const half = flat.size / 2;
  const cy = Math.cos(pose.yaw);
  const sy = Math.sin(pose.yaw);
  const ct = Math.cos(pose.tilt);
  const st = Math.sin(pose.tilt);
  model.systems.forEach((s, i) => {
    const x = points[i * 3];
    const y = points[i * 3 + 1];
    const z = points[i * 3 + 2];
    const xr = x * cy - z * sy;
    const zr = x * sy + z * cy;
    const f = flat.systems[i];
    s.x = f.x + (half + xr - f.x) * pose.slide;
    s.y = f.y + (half - zr * ct - y * st - f.y) * pose.slide;
    const depth = (y * ct - zr * st) / radius;
    band[i] = clamp(Math.floor(((depth + 1) / 2) * DEPTH_BANDS), 0, DEPTH_BANDS - 1);
  });
  model.regions.forEach((r, k) => {
    const members = orbit.regionMembers[k];
    if (!members.length) return;
    let sx = 0;
    let sy2 = 0;
    for (const i of members) {
      sx += model.systems[i].x;
      sy2 += model.systems[i].y;
    }
    r.x = sx / members.length;
    r.y = sy2 / members.length;
  });
}

export function depthCue(pose: Pose): { alpha: number[]; size: number[] } {
  const k = clamp(pose.tilt / OPEN_POSE.tilt, 0, 1) * pose.slide;
  return {
    alpha: FAR_ALPHA.map((a) => 1 - (1 - a) * k),
    size: FAR_SIZE.map((s) => 1 - (1 - s) * k),
  };
}

const wrapAngle = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export function turnPose(pose: Pose, dx: number, dy: number): Pose {
  return {
    ...pose,
    yaw: wrapAngle(pose.yaw + dx * TURN_PER_PX),
    tilt: clamp(pose.tilt + dy * TURN_PER_PX, 0, MAX_TILT),
  };
}

const ease = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function switchPose(from: Pose, to: Pose, t: number): Pose {
  const first = ease(clamp(t * 2, 0, 1));
  const second = ease(clamp(t * 2 - 1, 0, 1));
  const opening = to.slide > from.slide;
  const slideT = opening ? first : second;
  const turnT = opening ? second : first;
  return {
    slide: lerp(from.slide, to.slide, slideT),
    tilt: lerp(from.tilt, to.tilt, turnT),
    yaw: lerp(from.yaw, to.yaw, turnT),
  };
}
