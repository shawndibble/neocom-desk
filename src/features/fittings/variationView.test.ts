import { describe, expect, it } from 'vitest';
import { MAX_PICKED } from '@/engine/fittings/variationTable';
import { INITIAL_VIEW, variationViewReducer, type VariationView } from './variationView';

function run(...steps: Parameters<typeof variationViewReducer>[1][]): VariationView {
  return steps.reduce(variationViewReducer, INITIAL_VIEW);
}

describe('variationViewReducer', () => {
  it('ticks and unticks a variant', () => {
    expect(run({ type: 'pick', typeId: 1 }).picked).toEqual([1]);
    expect(run({ type: 'pick', typeId: 1 }, { type: 'pick', typeId: 1 }).picked).toEqual([]);
  });

  it('stops ticking at the compare limit but still lets one be unticked', () => {
    const ids = Array.from({ length: MAX_PICKED + 1 }, (_, i) => i + 1);
    const full = run(...ids.map((typeId) => ({ type: 'pick' as const, typeId })));
    expect(full.picked).toEqual(ids.slice(0, MAX_PICKED));
    expect(variationViewReducer(full, { type: 'pick', typeId: 1 }).picked).not.toContain(1);
  });

  it('removing a row also unticks it', () => {
    const view = run({ type: 'pick', typeId: 1 }, { type: 'hide', typeId: 1 });
    expect(view.hidden.has(1)).toBe(true);
    expect(view.picked).toEqual([]);
  });

  it('keeps only the ticked rows by removing every other one', () => {
    const view = run({ type: 'pick', typeId: 2 }, { type: 'keepPicked', allTypeIds: [1, 2, 3] });
    expect([...view.hidden].sort()).toEqual([1, 3]);
    expect(view.picked).toEqual([2]);
  });

  it('shows every removed row again', () => {
    const view = run({ type: 'hide', typeId: 1 }, { type: 'hide', typeId: 2 }, { type: 'showAll' });
    expect(view.hidden.size).toBe(0);
  });

  it('opens the compare view only with at least two ticked rows', () => {
    expect(run({ type: 'pick', typeId: 1 }, { type: 'compare' }).comparing).toBe(false);
    const two = run({ type: 'pick', typeId: 1 }, { type: 'pick', typeId: 2 }, { type: 'compare' });
    expect(two.comparing).toBe(true);
  });

  it('leaves the compare view when a column is dropped below two', () => {
    const view = run(
      { type: 'pick', typeId: 1 },
      { type: 'pick', typeId: 2 },
      { type: 'compare' },
      { type: 'pick', typeId: 2 }
    );
    expect(view.comparing).toBe(false);
    expect(view.picked).toEqual([1]);
  });

  it('goes back to the list keeping the ticks', () => {
    const view = run(
      { type: 'pick', typeId: 1 },
      { type: 'pick', typeId: 2 },
      { type: 'compare' },
      { type: 'back' }
    );
    expect(view.comparing).toBe(false);
    expect(view.picked).toEqual([1, 2]);
  });

  it('resets to an untouched list', () => {
    const view = run({ type: 'pick', typeId: 1 }, { type: 'hide', typeId: 2 }, { type: 'reset' });
    expect(view).toEqual(INITIAL_VIEW);
  });
});
