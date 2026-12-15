import { HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import { dueSoon } from './deadlines';
import {
  type CorpBoardItem,
  type CorpBoardItemKind,
  type CorpBoardSeverity,
  type CorpBoardTiming,
} from './board';

const NOW = new Date(2026, 8, 7, 12, 0, 0).getTime();

function item(
  overrides: Partial<CorpBoardItem> & { id: string } & Record<string, unknown>
): CorpBoardItem {
  const timing = (overrides.timing ?? 'timed') as CorpBoardTiming;
  const deadlineMs = overrides.deadlineMs ?? (timing === 'timed' ? NOW + HOUR_MS : null);
  return {
    kind: 'structureFuel' as CorpBoardItemKind,
    subject: 'Somewhere',
    detail: '',
    deadlineMs,
    remainingMs: deadlineMs === null ? null : deadlineMs - NOW,
    timing,
    severity: 'clear' as CorpBoardSeverity,
    typeId: null,
    withinStaleWindow: false,
    ...overrides,
  } as CorpBoardItem;
}

describe('dueSoon', () => {
  it('counts everything inside the window', () => {
    const result = dueSoon(
      [
        item({ id: 'now-ish', deadlineMs: NOW + HOUR_MS }),
        item({ id: 'late-today', deadlineMs: NOW + 23 * HOUR_MS }),
        item({ id: 'tomorrow', deadlineMs: NOW + 30 * HOUR_MS }),
      ],
      NOW
    );

    expect(result.total).toBe(2);
    expect(result.overdue).toBe(0);
  });

  it('counts an item exactly on the window edge', () => {
    expect(dueSoon([item({ id: 'edge', deadlineMs: NOW + 86_400_000 })], NOW).total).toBe(1);
  });

  it('reports overdue items separately, and inside the total', () => {
    const result = dueSoon(
      [
        item({ id: 'late', deadlineMs: NOW - 9 * HOUR_MS }),
        item({ id: 'dry', timing: 'passed', deadlineMs: null }),
        item({ id: 'soon', deadlineMs: NOW + 2 * HOUR_MS }),
      ],
      NOW
    );

    expect(result.total).toBe(3);
    expect(result.overdue).toBe(2);
  });

  it('excludes untimed items — they have no deadline to be inside a window', () => {
    const result = dueSoon(
      [item({ id: 'offline', kind: 'serviceOffline', timing: 'untimed', deadlineMs: null })],
      NOW
    );

    expect(result).toEqual({ total: 0, overdue: 0 });
  });

  it('takes a custom window', () => {
    const items = [item({ id: 'in-3h', deadlineMs: NOW + 3 * HOUR_MS })];

    expect(dueSoon(items, NOW, 2 * HOUR_MS).total).toBe(0);
    expect(dueSoon(items, NOW, 4 * HOUR_MS).total).toBe(1);
  });
});
