import { describe, expect, it } from 'vitest';
import { buildStarMapModel } from './model';
import {
  DEPTH_BANDS,
  FLAT_POSE,
  MAX_TILT,
  OPEN_POSE,
  depthCue,
  orbitModel,
  placeOrbit,
  switchPose,
  turnPose,
  type Pose,
} from './orbit';

const starMap = {
  size: 1000,
  systems: [1, 100, 200, 20, 2, 300, 400, 20, 3, 900, 800, 21],
  constellations: { 20: 'A', 21: 'B' },
  regions: { 10: 'West', 11: 'East' },
};
const systems = [
  { id: 1, name: 'One', security: 0.9, regionId: 10 },
  { id: 2, name: 'Two', security: 0.5, regionId: 10 },
  { id: 3, name: 'Three', security: -0.2, regionId: 11 },
];
const flat = buildStarMapModel(starMap, systems, { 1: [2], 2: [1, 3], 3: [2] });
const positions = [1, -10, 0, 0, 2, 0, 5, 0, 3, 10, -5, 0];

const at = (o: ReturnType<typeof orbitModel>, id: number) => {
  const s = o.model.byId.get(id)!;
  return [Math.round(s.x), Math.round(s.y)];
};

describe('orbitModel', () => {
  it('copies the model so placing never moves the flat one', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, OPEN_POSE);
    expect(flat.byId.get(1)).toMatchObject({ x: 100, y: 200 });
    expect(o.model.projected).toBe(true);
    expect(o.model.edges.every((e) => o.model.byId.get(e.a.id) === e.a)).toBe(true);
  });

  it('puts the flat pose exactly on the flat layout, regions included', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, OPEN_POSE);
    placeOrbit(o, FLAT_POSE);
    expect(at(o, 1)).toEqual([100, 200]);
    expect(at(o, 3)).toEqual([900, 800]);
    expect(o.model.regions.find((r) => r.id === 10)).toMatchObject({ x: 200, y: 300 });
  });

  it('looks straight down on the true positions when slid but not tilted: x right, z up', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, { slide: 1, tilt: 0, yaw: 0 });
    const [x1] = at(o, 1);
    const [x3] = at(o, 3);
    expect(x1).toBeLessThan(x3);
    expect(at(o, 1)[1]).toBe(at(o, 3)[1]);
  });

  it('lifts higher systems up the screen as it tilts', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, { slide: 1, tilt: MAX_TILT, yaw: 0 });
    expect(at(o, 2)[1]).toBeLessThan(at(o, 1)[1]);
    expect(at(o, 3)[1]).toBeGreaterThan(at(o, 1)[1]);
  });

  it('turns about the vertical axis', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, { slide: 1, tilt: 0, yaw: Math.PI });
    expect(at(o, 1)[0]).toBeGreaterThan(at(o, 3)[0]);
  });

  it('bands systems by depth, higher nearer when looking down', () => {
    const o = orbitModel(flat, positions);
    placeOrbit(o, { slide: 1, tilt: 0, yaw: 0 });
    const band = (id: number) => o.band[flat.indexOf.get(id)!];
    expect(band(2)).toBeGreaterThan(band(3));
    expect(band(2)).toBeGreaterThanOrEqual(band(1));
    expect(band(1)).toBeGreaterThanOrEqual(band(3));
    expect(Math.max(...o.band)).toBeLessThan(DEPTH_BANDS);
  });
});

describe('depthCue', () => {
  it('is no cue at all on the flat pose', () => {
    const cue = depthCue(FLAT_POSE);
    expect(cue.alpha.every((a) => a === 1)).toBe(true);
    expect(cue.size.every((s) => s === 1)).toBe(true);
  });

  it('makes far bands smaller and fainter once tilted, the nearest band unchanged', () => {
    const cue = depthCue(OPEN_POSE);
    expect(cue.alpha[0]).toBeLessThan(cue.alpha[DEPTH_BANDS - 1]);
    expect(cue.size[0]).toBeLessThan(cue.size[DEPTH_BANDS - 1]);
    expect(cue.alpha[DEPTH_BANDS - 1]).toBe(1);
  });
});

describe('turnPose', () => {
  it('turns with sideways drag and tilts with vertical drag, tilt kept in range', () => {
    const turned = turnPose(OPEN_POSE, 100, 0);
    expect(turned.yaw).toBeGreaterThan(0);
    expect(turned.tilt).toBe(OPEN_POSE.tilt);
    expect(turnPose(OPEN_POSE, 0, 1e6).tilt).toBe(MAX_TILT);
    expect(turnPose(OPEN_POSE, 0, -1e6).tilt).toBe(0);
  });

  it('keeps yaw within one turn either way', () => {
    const yaw = turnPose(OPEN_POSE, 1e5, 0).yaw;
    expect(Math.abs(yaw)).toBeLessThanOrEqual(Math.PI);
  });
});

describe('switchPose', () => {
  const turned: Pose = { slide: 1, tilt: 1, yaw: 0.8 };

  it('opening slides first, then tilts', () => {
    expect(switchPose(FLAT_POSE, OPEN_POSE, 0.5)).toEqual({ slide: 1, tilt: 0, yaw: 0 });
    expect(switchPose(FLAT_POSE, OPEN_POSE, 0.25).tilt).toBe(0);
    expect(switchPose(FLAT_POSE, OPEN_POSE, 0.75).slide).toBe(1);
    expect(switchPose(FLAT_POSE, OPEN_POSE, 1)).toEqual(OPEN_POSE);
  });

  it('closing untilts and unturns first, then slides back', () => {
    expect(switchPose(turned, FLAT_POSE, 0.5)).toEqual({ slide: 1, tilt: 0, yaw: 0 });
    expect(switchPose(turned, FLAT_POSE, 0.75).tilt).toBe(0);
    expect(switchPose(turned, FLAT_POSE, 1)).toEqual(FLAT_POSE);
    expect(switchPose(turned, FLAT_POSE, 0)).toEqual(turned);
  });
});
