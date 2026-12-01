import { describe, expect, it } from 'vitest';
import {
  COUNT_ANCHORS,
  COUNT_STEPS,
  JUMP_BUCKETS,
  NPC_KILL_BUCKETS,
  SHIP_KILL_BUCKETS,
  bucketOf,
  countBuckets,
} from './countScale';

describe('COUNT_STEPS', () => {
  it('runs gray, blue, yellow, orange, red on the even steps, blends between', () => {
    expect(COUNT_STEPS).toHaveLength(9);
    expect([0, 2, 4, 6, 8].map((i) => COUNT_STEPS[i])).toEqual([
      COUNT_ANCHORS.gray,
      COUNT_ANCHORS.blue,
      COUNT_ANCHORS.yellow,
      COUNT_ANCHORS.orange,
      COUNT_ANCHORS.red,
    ]);
    for (const step of COUNT_STEPS) expect(step).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('lifts and desaturates the blue-to-yellow middle, so it never reads as a muddy green', () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(COUNT_STEPS[3].slice(i, i + 2), 16));
    expect(Math.min(r, g, b)).toBeGreaterThan(180);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(30);
  });
});

describe('countBuckets', () => {
  it('labels each bucket with its range, the last open-ended', () => {
    expect(countBuckets([0, 1, 3], ['#000000', '#111111', '#222222'])).toEqual([
      { from: 0, label: '0', color: '#000000' },
      { from: 1, label: '1–2', color: '#111111' },
      { from: 3, label: '3+', color: '#222222' },
    ]);
  });

  it('follows DESIGN.md edges for every count layer', () => {
    expect(JUMP_BUCKETS.map((b) => b.label)).toEqual([
      '0',
      '1–9',
      '10–49',
      '50–99',
      '100–149',
      '150–299',
      '300–499',
      '500–999',
      '1000+',
    ]);
    expect(NPC_KILL_BUCKETS.map((b) => b.from)).toEqual([0, 1, 10, 50, 100, 200, 300, 500, 800]);
    expect(SHIP_KILL_BUCKETS.map((b) => b.label)).toEqual(['0', '1–2', '3–5', '6–9', '10+']);
    expect(SHIP_KILL_BUCKETS.map((b) => b.color)).toEqual(Object.values(COUNT_ANCHORS));
  });
});

describe('bucketOf', () => {
  it('finds the step a value falls in, edges inclusive', () => {
    expect(bucketOf(0, JUMP_BUCKETS)).toBe(0);
    expect(bucketOf(1, JUMP_BUCKETS)).toBe(1);
    expect(bucketOf(9, JUMP_BUCKETS)).toBe(1);
    expect(bucketOf(10, JUMP_BUCKETS)).toBe(2);
    expect(bucketOf(999, JUMP_BUCKETS)).toBe(7);
    expect(bucketOf(3000, JUMP_BUCKETS)).toBe(8);
    expect(bucketOf(5, SHIP_KILL_BUCKETS)).toBe(2);
  });

  it('puts a negative or missing count in the zero bucket', () => {
    expect(bucketOf(-3, NPC_KILL_BUCKETS)).toBe(0);
    expect(bucketOf(Number.NaN, NPC_KILL_BUCKETS)).toBe(0);
  });
});
