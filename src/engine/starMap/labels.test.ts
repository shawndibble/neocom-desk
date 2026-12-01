import { describe, expect, it } from 'vitest';
import { LABEL_HEIGHT, placeLabels, roomForNames } from './labels';

const label = (id: number, x: number, y: number, strong = false, width = 40) => ({
  id,
  x,
  y,
  width,
  strong,
});

describe('placeLabels', () => {
  it('places every label that fits, skipping one that would overlap a placed one', () => {
    const placed = placeLabels([label(1, 0, 0), label(2, 10, 2), label(3, 0, 100)]);
    expect(placed.map((p) => p.id)).toEqual([1, 3]);
  });

  it('moves a clashing strong label down a line instead of dropping it', () => {
    const placed = placeLabels([label(1, 0, 0, true), label(2, 10, 2, true)]);
    expect(placed).toEqual([
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 2 + LABEL_HEIGHT - 1 },
    ]);
  });

  it('keeps labels far apart in separate grid cells and checks across cell edges', () => {
    const placed = placeLabels([label(1, 60, 0, false, 10), label(2, 65, 0, false, 10)]);
    expect(placed.map((p) => p.id)).toEqual([1]);
  });
});

describe('roomForNames', () => {
  it('allows names while the systems on screen leave enough area each', () => {
    expect(roomForNames(400, { width: 1440, height: 800 })).toBe(true);
    expect(roomForNames(2000, { width: 1440, height: 800 })).toBe(false);
  });
});
