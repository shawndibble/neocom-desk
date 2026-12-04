import { describe, expect, it } from 'vitest';
import type { CharacterBoardItem } from '@/engine/character/board';
import { boardItemHref } from './boardItemHref';

const item = (overrides: Partial<CharacterBoardItem>): CharacterBoardItem => ({
  id: 'x',
  sourceId: '55',
  kind: 'industryJob',
  subject: 's',
  detail: '',
  deadlineMs: 0,
  remainingMs: 0,
  response: null,
  important: false,
  ...overrides,
});

describe('boardItemHref', () => {
  it.each([
    ['contractExpiry', '/contracts/history?highlight=55'],
    ['industryJob', '/industry?highlight=55'],
    ['orderExpiry', '/market/orders?highlight=55'],
    ['skillTraining', '/skills'],
    ['structureFuel', '/corp/structures'],
  ] as const)('%s opens %s', (kind, href) => {
    expect(boardItemHref(item({ kind }))).toBe(href);
  });

  it('planet extraction highlights its colony by planet id', () => {
    expect(boardItemHref(item({ kind: 'planetExtraction', detailId: '9' }))).toBe(
      '/planetary-industry/colonies?highlight=9'
    );
  });

  it('kinds without a target stay plain', () => {
    expect(boardItemHref(item({ kind: 'moonChunk' }))).toBeNull();
    expect(boardItemHref(item({ kind: 'corpJob' }))).toBeNull();
  });
});
