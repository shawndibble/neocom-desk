import { describe, expect, it } from 'vitest';
import { barNameShows, STACK_BELOW_PX, timelineStacks } from './timelineGeometry';

describe('timelineStacks', () => {
  it('keeps the side label column until the chart is measured', () => {
    expect(timelineStacks(0, 1)).toBe(false);
  });

  it('stacks lane names above their bars in a phone-wide or quarter-wide card', () => {
    expect(timelineStacks(358, 1)).toBe(true);
    expect(timelineStacks(STACK_BELOW_PX - 1, 1)).toBe(true);
  });

  it('keeps the side label column in a half-width card and wider', () => {
    expect(timelineStacks(STACK_BELOW_PX, 1)).toBe(false);
    expect(timelineStacks(680, 1)).toBe(false);
  });

  it('stacks a wider card when the text size is raised', () => {
    expect(timelineStacks(560, 1)).toBe(false);
    expect(timelineStacks(560, 1.25)).toBe(true);
  });
});

describe('barNameShows', () => {
  it('names every bar until the plot is measured', () => {
    expect(barNameShows('Hobgoblin I ×10', 0, 1)).toBe(true);
  });

  it('names a bar the whole name fits', () => {
    expect(barNameShows('Efa VII', 60, 1)).toBe(true);
  });

  it('names a bar that holds three letters and an ellipsis', () => {
    expect(barNameShows('Helium Fuel Block', 40, 1)).toBe(true);
  });

  it('leaves a bar too narrow for three letters unnamed rather than one letter and an ellipsis', () => {
    expect(barNameShows('Helium Fuel Block', 22, 1)).toBe(false);
    expect(barNameShows('Efa IV', 18, 1)).toBe(false);
  });

  it('names a short name in full when it fits, however short', () => {
    expect(barNameShows('IV', 30, 1)).toBe(true);
  });

  it('needs a wider bar when the text size is raised', () => {
    expect(barNameShows('Helium Fuel Block', 40, 1.25)).toBe(false);
  });
});
