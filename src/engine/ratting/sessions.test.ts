import { describe, expect, it } from 'vitest';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { essTotal, rattingSessions, rattingSummary, SESSION_GAP_MS, TICK_MS } from './sessions';

const T0 = Date.parse('2026-12-01T18:00:00Z');
const MIN = 60_000;
let nextId = 1;

function tick(
  minutes: number,
  amount = 1_000_000,
  extra: Partial<WalletJournalEntry> = {}
): WalletJournalEntry {
  return {
    id: nextId++,
    date: new Date(T0 + minutes * MIN).toISOString(),
    ref_type: 'bounty_prizes',
    description: '',
    amount,
    tax: 0,
    context_id: 30002537,
    context_id_type: 'system_id',
    ...extra,
  };
}

const run = (from: number, count: number, extra: Partial<WalletJournalEntry> = {}) =>
  Array.from({ length: count }, (_, i) => tick(from + i * 20, 1_000_000, extra));

describe('rattingSessions', () => {
  it('has no sessions without bounty entries', () => {
    expect(rattingSessions([])).toEqual([]);
    expect(rattingSessions([tick(0, 5, { ref_type: 'player_donation' })])).toEqual([]);
  });

  it('adds the first tick back: nine ticks are three hours', () => {
    const [session, ...rest] = rattingSessions(run(0, 9));
    expect(rest).toEqual([]);
    expect(session!.durationMs).toBe(8 * TICK_MS + TICK_MS);
    expect(session!.durationMs).toBe(3 * 60 * MIN);
    expect(session!.isk).toBe(9_000_000);
    expect(session!.start).toBe(T0);
    expect(session!.end).toBe(T0 + 8 * TICK_MS);
  });

  it('counts a single tick as twenty minutes', () => {
    expect(rattingSessions([tick(0)])[0]!.durationMs).toBe(TICK_MS);
  });

  it('splits on a two-hour gap', () => {
    const sessions = rattingSessions([...run(0, 3), ...run(160, 2)]);
    expect(sessions.map((s) => s.ticks)).toEqual([3, 2]);
  });

  it('splits above 40 minutes and keeps 40', () => {
    expect(SESSION_GAP_MS).toBe(40 * MIN);
    expect(rattingSessions([tick(0), tick(40)])).toHaveLength(1);
    expect(rattingSessions([tick(0), tick(41)])).toHaveLength(2);
    expect(rattingSessions([tick(0), tick(39)])).toHaveLength(1);
  });

  it('sorts entries that arrive out of order', () => {
    const sessions = rattingSessions([tick(40), tick(0), tick(20)]);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.start).toBe(T0);
  });

  it('names the system with the most ISK when a session moves', () => {
    const moved = [
      tick(0, 1, { context_id: 1 }),
      tick(20, 5, { context_id: 2 }),
      tick(40, 5, { context_id: 2 }),
      tick(60, 1, { context_id: 1 }),
    ];
    const [session] = rattingSessions(moved);
    expect(session!.systemId).toBe(2);
    expect(session!.bySystem.map((s) => [s.systemId, s.isk, s.ticks])).toEqual([
      [2, 10, 2],
      [1, 2, 2],
    ]);
  });

  it('sums corp tax and leaves ticks without a system unattributed', () => {
    const [session] = rattingSessions([
      tick(0, 90, { tax: 10 }),
      tick(20, 90, { tax: 10, context_id: undefined, context_id_type: undefined }),
    ]);
    expect(session!.tax).toBe(20);
    expect(session!.isk).toBe(180);
    expect(session!.bySystem.map((s) => s.systemId)).toEqual([30002537, null]);
  });

  it('adds up NPC kills and picks the top faction', () => {
    const factions = new Map<number, string | null>([
      [1, 'Guristas'],
      [2, 'Serpentis'],
      [3, null],
    ]);
    const [session] = rattingSessions(
      [tick(0, 1, { reason: '1: 4, 3: 9' }), tick(20, 1, { reason: '2: 2, 1: 1' })],
      factions
    );
    expect(session!.kills).toBe(16);
    expect(session!.faction).toBe('Guristas');
    expect(rattingSessions([tick(0, 1, { reason: '1: 4' })])[0]!.faction).toBeNull();
  });

  it('skips ESS transfers', () => {
    expect(rattingSessions([tick(0, 5, { ref_type: 'ess_escrow_transfer' })])).toEqual([]);
  });
});

describe('essTotal', () => {
  it('sums only ESS transfers', () => {
    expect(
      essTotal([
        tick(0, 7, { ref_type: 'ess_escrow_transfer' }),
        tick(5, 3),
        tick(9, 2, { ref_type: 'ess_escrow_transfer' }),
      ])
    ).toBe(9);
  });
});

describe('rattingSummary', () => {
  it('is empty with no sessions and no ESS', () => {
    expect(rattingSummary([], 0)).toEqual({
      isk: 0,
      essIsk: 0,
      hours: 0,
      iskPerHour: null,
      systems: [],
      best: null,
    });
  });

  it('totals ISK and hours, and ISK per hour excludes ESS', () => {
    const summary = rattingSummary(rattingSessions(run(0, 9)), 3_000_000);
    expect(summary.hours).toBe(3);
    expect(summary.isk).toBe(12_000_000);
    expect(summary.essIsk).toBe(3_000_000);
    expect(summary.iskPerHour).toBe(3_000_000);
  });

  it('ranks systems by ISK per hour and counts sessions per system touched', () => {
    const sessions = rattingSessions([
      ...run(0, 6, { context_id: 1 }),
      ...run(600, 3, { context_id: 2 }),
      ...run(1200, 6, { context_id: 1 }),
    ]);
    const summary = rattingSummary(sessions, 0);
    expect(summary.systems.map((s) => [s.systemId, s.sessions])).toEqual([
      [1, 2],
      [2, 1],
    ]);
    expect(summary.systems[0]!.hours).toBe(4);
    expect(summary.best?.systemId).toBe(1);
  });

  it('does not call a system under one hour best', () => {
    const summary = rattingSummary(rattingSessions([tick(0, 9_000_000, { context_id: 5 })]), 0);
    expect(summary.systems).toHaveLength(1);
    expect(summary.best).toBeNull();
    expect(summary.iskPerHour).toBe(27_000_000);
  });

  it('shows ESS-only totals without ISK per hour or rows', () => {
    const summary = rattingSummary([], 5_000_000);
    expect(summary.isk).toBe(5_000_000);
    expect(summary.iskPerHour).toBeNull();
    expect(summary.systems).toEqual([]);
  });

  it('spreads a session across the systems it ran in', () => {
    const sessions = rattingSessions([
      tick(0, 1, { context_id: 1 }),
      tick(20, 1, { context_id: 1 }),
      tick(40, 1, { context_id: 2 }),
      tick(60, 1, { context_id: 2 }),
    ]);
    const summary = rattingSummary(sessions, 0);
    expect(summary.systems.map((s) => [s.systemId, s.sessions])).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect(summary.systems[0]!.hours).toBeCloseTo(2 / 3);
    expect(summary.systems[1]!.hours).toBeCloseTo(2 / 3);
    expect(summary.hours).toBeCloseTo(4 / 3);
  });
});
