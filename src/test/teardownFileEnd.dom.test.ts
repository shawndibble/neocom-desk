import { initializeApp } from 'firebase/app';
import { getFunctions } from 'firebase/functions';
import { expect, it, vi } from 'vitest';
import { endFileWork } from './teardown';

function macrotasks(count: number): Promise<void> {
  return count === 0
    ? Promise.resolve()
    : new Promise<void>((resolve) => setImmediate(resolve)).then(() => macrotasks(count - 1));
}

it('ending a file finishes its IndexedDB work and lets none start afterwards', async () => {
  const self = Object.getOwnPropertyDescriptor(globalThis, 'self')!;
  const early = vi.fn();
  const late = vi.fn();
  indexedDB.open('early').onsuccess = early;

  await endFileWork();
  expect(early).toHaveBeenCalled();

  indexedDB.open('late').onsuccess = late;
  getFunctions(initializeApp({ projectId: 'late' }, 'late'));
  Reflect.deleteProperty(globalThis, 'self');
  try {
    await macrotasks(50);
  } finally {
    Object.defineProperty(globalThis, 'self', self);
  }

  expect(late).not.toHaveBeenCalled();
});
