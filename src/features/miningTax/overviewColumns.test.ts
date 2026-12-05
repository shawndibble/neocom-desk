import { describe, expect, it } from 'vitest';
import { db } from '@/db';
import {
  availableOverviewColumns,
  DEFAULT_VISIBLE_OVERVIEW_COLUMNS,
  useVisibleOverviewColumns,
  VISIBLE_OVERVIEW_COLUMNS_KEY,
  visibleAvailableColumns,
  withRefineDelta,
} from './overviewColumns';

describe('availableOverviewColumns', () => {
  it('offers every column when refining is on and more than one character is tracked', () => {
    expect(availableOverviewColumns(true, true)).toEqual([
      'character',
      'system',
      'oreBreakdown',
      'units',
      'volume',
      'rawValue',
      'buyValue',
      'sellValue',
      'refineValue',
      'refineDelta',
    ]);
  });

  it('drops the refined columns when refining is off (issue #1281 gate)', () => {
    expect(availableOverviewColumns(false, true)).not.toContain('refineValue');
    expect(availableOverviewColumns(false, true)).not.toContain('refineDelta');
  });

  it('drops character when only one character is tracked', () => {
    expect(availableOverviewColumns(true, false)).not.toContain('character');
  });
});

describe('visibleAvailableColumns', () => {
  it('narrows the stored preference to what is actually offered right now', () => {
    const visible = ['character', 'refineValue', 'volume'] as const;
    expect(visibleAvailableColumns(visible, false, true)).toEqual(['character', 'volume']);
  });

  it('leaves the stored preference untouched when everything is available', () => {
    expect(visibleAvailableColumns(DEFAULT_VISIBLE_OVERVIEW_COLUMNS, true, true)).toEqual(
      DEFAULT_VISIBLE_OVERVIEW_COLUMNS
    );
  });
});

describe('the stored column list', () => {
  it('drops the retired Total column and keeps the rest', async () => {
    await db.settings.put({
      key: VISIBLE_OVERVIEW_COLUMNS_KEY,
      value: ['system', 'total', 'rawValue'],
    });
    useVisibleOverviewColumns.setState({ hydrated: false });
    await useVisibleOverviewColumns.getState().hydrate();
    expect(useVisibleOverviewColumns.getState().value).toEqual(['system', 'rawValue']);
  });

  it('gains Refine +/- beside a stored Refined value', () => {
    expect(withRefineDelta(['system', 'refineValue'])).toEqual([
      'system',
      'refineValue',
      'refineDelta',
    ]);
    expect(withRefineDelta(['system'])).toEqual(['system']);
  });

  it('shows Refine +/- by default', () => {
    expect(DEFAULT_VISIBLE_OVERVIEW_COLUMNS).toContain('refineDelta');
  });
});
