import { describe, expect, it } from 'vitest';
import { finishedWithin } from './officerNotify.js';

describe('finishedWithin', () => {
  it('reports a task that finishes in time', async () => {
    expect(await finishedWithin(Promise.resolve(), 50)).toBe(true);
  });

  it('reports a task that runs past the budget', async () => {
    const never = new Promise<void>(() => {});
    expect(await finishedWithin(never, 1)).toBe(false);
  });
});
