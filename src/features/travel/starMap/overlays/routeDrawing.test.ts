import { describe, expect, it } from 'vitest';
import { MAP_BG } from '../starMapRender';
import { CHEVRON_COLOR, chevronMarks, drawChevrons } from './routeDrawing';

describe('chevronMarks', () => {
  it('spaces chevrons evenly along the whole line, carrying the gap over corners', () => {
    const marks = chevronMarks(
      [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
      60
    );
    expect(marks.map((m) => [Math.round(m.x), Math.round(m.y)])).toEqual([
      [30, 0],
      [90, 0],
      [100, 50],
    ]);
    expect(marks[0].angle).toBe(0);
    expect(marks[2].angle).toBeCloseTo(Math.PI / 2);
  });

  it('draws none on a line with no length', () => {
    expect(
      chevronMarks(
        [
          [5, 5],
          [5, 5],
        ],
        60
      )
    ).toEqual([]);
  });
});

describe('drawChevrons', () => {
  it('strokes light marks over the line, never the casing colour', () => {
    const styles: unknown[] = [];
    const ctx = {
      set strokeStyle(v: unknown) {
        styles.push(v);
      },
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
    } as unknown as CanvasRenderingContext2D;
    drawChevrons(ctx, [
      [0, 0],
      [200, 0],
    ]);
    expect(styles).toEqual([CHEVRON_COLOR]);
    expect(CHEVRON_COLOR).not.toBe(MAP_BG);
  });
});
