import { describe, expect, it } from 'vitest';
import type { Widget } from './layout';
import { distinctKinds, visibleWidgets } from './visibility';

const w = (id: string, kind: string): Widget => ({
  id,
  kind,
  size: 'S',
  view: 'number',
  scope: 'header',
});

describe('visibleWidgets', () => {
  const layout = [w('a', 'wallet'), w('b', 'mail'), w('c', 'fromTheFuture'), w('d', 'wallet')];

  it('drops kinds this build does not know, in order, keeping duplicates of a kind', () => {
    expect(visibleWidgets(layout).map((x) => x.id)).toEqual(['a', 'b', 'd']);
  });
});

describe('distinctKinds', () => {
  it('lists each kind once, in first-seen order', () => {
    expect(distinctKinds([w('a', 'wallet'), w('b', 'mail'), w('c', 'wallet')])).toEqual([
      'wallet',
      'mail',
    ]);
  });
});
