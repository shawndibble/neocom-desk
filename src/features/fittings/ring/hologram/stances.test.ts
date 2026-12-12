import { describe, expect, it } from 'vitest';
import type { MoveEntry } from './moves';
import { STANCE_CLIPS, StanceDirector, overlayParts, unpackStances } from './stances';

const HALF = Math.SQRT1_2;
const held = (x: number, y: number, z: number, w: number) => [
  0,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  w,
  0,
  0,
  0,
  0,
];
const swung = [0, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 0];
const radar = [0, 0, 0, 4, 120, 2, 0, 0, 0, 0, 1, 120, 0, 0, 1, 0, 0, 0, 0, 0];
const moves: MoveEntry = {
  unit: 0.01,
  bones: [radar, held(0, 0, 0, 1)],
  vertices: [1, 2, 2, 2],
  carries: [1, 0, 0, 1, 1],
};
const entry = Object.fromEntries([
  ['bones', [2]],
  ...STANCE_CLIPS.map((clip) => [clip, [clip.includes('>') ? swung : held(0, 0, HALF, HALF)]]),
]);
const riders = { cones: 0, engines: 0 };
const ticks = (clip: string) => (clip.includes('>') ? 2 : 0);

describe('unpackStances', () => {
  it('poses each clip with the idle rows, and only its own parts replaced', () => {
    const stances = unpackStances(entry, moves, 4, 0, riders)!;
    expect(stances.parts).toEqual([2]);
    expect([...stances.clips.keys()]).toEqual(STANCE_CLIPS);
    expect(stances.lengths.get('defense')).toBe(0);
    expect(stances.lengths.get('defense>propulsion')).toBe(2);
    const shift = stances.clips.get('defense>propulsion')!;
    shift.pose(1);
    expect(shift.turns[2 * 4 + 2]).toBeCloseTo(Math.sin(Math.PI / 8), 5);
    expect(shift.carry).toBe(0);
  });

  it('refuses an entry that misses a clip, names a part the idle entry lacks, or has no idle entry', () => {
    const { defense: _defense, ...short } = entry;
    void _defense;
    expect(unpackStances(short, moves, 4, 0, riders)).toBeNull();
    expect(unpackStances({ ...entry, bones: [3] }, moves, 4, 0, riders)).toBeNull();
    expect(unpackStances({ ...entry, bones: [2, 2] }, moves, 4, 0, riders)).toBeNull();
    expect(unpackStances(entry, null, 4, 0, riders)).toBeNull();
  });
});

describe('overlayParts', () => {
  it('copies only the named parts over the idle pose', () => {
    const stances = unpackStances(entry, moves, 4, 0, riders)!;
    const idle = stances.clips.get('propulsion')!;
    const shift = stances.clips.get('propulsion>sharpshooter')!;
    idle.pose(1);
    shift.pose(0.5);
    const radarTurn = idle.turns.slice(4, 8);
    overlayParts(idle, shift, stances.parts);
    expect(idle.turns.slice(4, 8)).toEqual(radarTurn);
    expect(idle.turns[2 * 4 + 2]).toBeCloseTo(Math.sin(Math.PI / 16), 5);
  });
});

describe('StanceDirector', () => {
  it('snaps when not animated and holds the mode it is in', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('propulsion', 10, false);
    expect(director.moving(10)).toBe(false);
    expect(director.frame(11)).toEqual({ clip: 'propulsion', seconds: 11 });
  });

  it('plays the clip between two modes once, then holds the new mode', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('sharpshooter', 10, true);
    expect(director.frame(11)).toEqual({ clip: 'defense>sharpshooter', seconds: 1 });
    expect(director.moving(11.9)).toBe(true);
    expect(director.moving(12)).toBe(false);
    expect(director.frame(12)).toEqual({ clip: 'sharpshooter', seconds: 12 });
  });

  it('waits for a running clip to end before it starts the next, as the game does', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('propulsion', 10, true);
    director.request('sharpshooter', 11, true);
    expect(director.kind).toBe('sharpshooter');
    expect(director.frame(11.5).clip).toBe('defense>propulsion');
    expect(director.frame(12.5)).toEqual({ clip: 'propulsion>sharpshooter', seconds: 0.5 });
    expect(director.frame(20)).toEqual({ clip: 'sharpshooter', seconds: 20 });
  });

  it('drops a queued change that asks for the mode the clip is going to', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('propulsion', 10, true);
    director.request('defense', 10.5, true);
    director.request('propulsion', 11, true);
    expect(director.frame(13)).toEqual({ clip: 'propulsion', seconds: 13 });
  });

  it('starts a clip at its first frame when a frame is timed just before the change', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('propulsion', 10, true);
    expect(director.frame(9.99)).toEqual({ clip: 'defense>propulsion', seconds: 0 });
  });

  it('does nothing when asked for the mode it holds', () => {
    const director = new StanceDirector('defense', ticks);
    director.request('defense', 10, true);
    expect(director.moving(10)).toBe(false);
  });
});
