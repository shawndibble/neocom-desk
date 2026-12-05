import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type MiningTaxAssignmentRecord, type PayeeRecord } from '@/db';
import type { MiningLedgerEntry } from '@/engine/miningTax/types';
import { computeOwnership } from '@/engine/miningTax/ownership';
import { planClosedDayFix as planWith, type ClosedDay } from '@/engine/corpTaxBook/closedDayFix';
import { readTombstones, tombstoneKey } from '@/sync/localBookkeeping';
import { MINING_TAX_ASSIGNMENTS, MINING_TAX_PAYMENT_LINKS, PAYEES } from '@/sync/syncedCollections';
import { coalesceAssignments } from './coalesce';
import { loadDefaultOptOuts, useDefaultOptOuts } from './defaultOptOuts';
import type { GroupMember, DisplayRow } from './groupRows';
import type { SessionContinuation } from './sessionContinuation';
import type { MoonMiningTaxRow } from './snapshot';
import {
  acceptNewTotal,
  assign,
  changePayee,
  combine,
  continueSession,
  deletePayee,
  dismiss,
  dismissOrphaned,
  dismissOwed,
  undoDismissOrphaned,
  fixClosedDay,
  undoClosedDayFix,
  unassign,
  uncombine,
  undoContinue,
  undoPayeeChange,
} from './ledgerActions';
import { loadPayeeRunningAccounts } from './paymentLinkStore';

const syncMock = vi.hoisted(() => ({ scheduleSync: vi.fn() }));
vi.mock('@/sync', () => syncMock);

const pricingMock = vi.hoisted(() => ({ loadUnitPricesOnDate: vi.fn() }));
vi.mock('./pricing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./pricing')>()),
  loadUnitPricesOnDate: pricingMock.loadUnitPricesOnDate,
}));

const CHAR = 1;
const SYSTEM = 30000142;
const ORE = 45490;
const PRICES = new Map([[ORE, 10]]);

function assignment(overrides: Partial<MiningTaxAssignmentRecord> = {}): MiningTaxAssignmentRecord {
  return {
    id: 'a1',
    characterId: CHAR,
    date: '2026-09-04',
    solarSystemId: SYSTEM,
    payeeId: 'p1',
    oreLines: [{ typeId: ORE, quantity: 100 }],
    taxPct: 10,
    estimatedValue: 1000,
    taxOwed: 100,
    status: 'outstanding',
    updatedAt: 1,
    ...overrides,
  };
}

function entry(date: string, quantity: number): MiningLedgerEntry {
  return {
    characterId: CHAR,
    date,
    solarSystemId: SYSTEM,
    oreLines: [{ typeId: ORE, quantity }],
  };
}

function row(e: MiningLedgerEntry, assignments: MiningTaxAssignmentRecord[]): MoonMiningTaxRow {
  return {
    characterId: CHAR,
    characterName: 'Pilot',
    entry: e,
    assignments,
    unassignedOreLines: assignments.length === 0 ? e.oreLines : [],
  };
}

function continuation(previous: MiningTaxAssignmentRecord): SessionContinuation {
  const nextRow = row(entry('2026-09-05', 50), []);
  const next: DisplayRow = {
    key: 'next',
    row: nextRow,
    assignment: null,
    status: 'unassigned',
  };
  return {
    next,
    previousRow: {
      key: 'prev',
      row: row(entry(previous.date, 100), [previous]),
      assignment: previous,
      status: 'outstanding',
    },
    previous,
    payeeId: previous.payeeId!,
  };
}

async function stored(): Promise<MiningTaxAssignmentRecord[]> {
  return db.miningTaxAssignments.toArray();
}

async function tombstonedIds(): Promise<string[]> {
  return (await readTombstones(tombstoneKey(MINING_TAX_ASSIGNMENTS, CHAR))).map((t) => t.id);
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  await db.miningTaxAssignments.clear();
  await db.payees.clear();
  await db.settings.clear();
  useDefaultOptOuts.setState({ value: [], hydrated: false });
  pricingMock.loadUnitPricesOnDate.mockResolvedValue({
    prices: PRICES,
    unpriced: new Set<number>(),
  });
});

describe('continueSession', () => {
  it('combines the next day into the previous one on its Payee and rate, then syncs once', async () => {
    const previous = assignment();
    await db.miningTaxAssignments.put(previous);

    const result = await continueSession(continuation(previous), () => PRICES);
    expect(result.ok).toBe(true);
    const records = await stored();
    expect(records).toHaveLength(2);
    const created = records.find((r) => r.id !== previous.id)!;
    const rejoined = records.find((r) => r.id === previous.id)!;
    expect(created.groupId).toBeDefined();
    expect(created.groupId).toBe(rejoined.groupId);
    expect(created).toMatchObject({ payeeId: 'p1', taxPct: 10, date: '2026-09-05' });
    expect(created.estimatedValue).toBe(500);
    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(1);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
  });

  it('reports already-assigned, writing nothing, when the next day was claimed meanwhile', async () => {
    const previous = assignment();
    const claimed = assignment({ id: 'other', date: '2026-09-05', payeeId: 'p2' });
    await db.miningTaxAssignments.bulkPut([previous, claimed]);

    const result = await continueSession(continuation(previous), () => PRICES);

    expect(result).toMatchObject({ ok: false, reason: 'already-assigned' });
    expect(await db.miningTaxAssignments.get(previous.id)).toEqual(previous);
    expect(await stored()).toHaveLength(2);
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });
});

describe('undoContinue', () => {
  it('removes the continued day (tombstoned) and un-combines a previous day that stood alone', async () => {
    const previous = assignment();
    await db.miningTaxAssignments.put(previous);
    const continued = await continueSession(continuation(previous), () => PRICES);
    if (!continued.ok) throw new Error('continue failed');
    syncMock.scheduleSync.mockClear();

    const result = await undoContinue(continued.value);

    expect(result.ok).toBe(true);
    const records = await stored();
    expect(records.map((r) => r.id)).toEqual([previous.id]);
    expect(records[0].groupId).toBeUndefined();
    expect(await tombstonedIds()).toEqual([continued.value.createdId]);
    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(1);
  });

  it('leaves a previous day that was already combined in its Combined Entry', async () => {
    const previous = assignment({ groupId: 'g1' });
    const earlier = assignment({ id: 'a0', date: '2026-09-03', groupId: 'g1' });
    await db.miningTaxAssignments.bulkPut([earlier, previous]);
    const continued = await continueSession(continuation(previous), () => PRICES);
    if (!continued.ok) throw new Error('continue failed');

    await undoContinue(continued.value);

    expect((await db.miningTaxAssignments.get(previous.id))?.groupId).toBe('g1');
    expect((await db.miningTaxAssignments.get(earlier.id))?.groupId).toBe('g1');
  });

  it('keeps what changed on the previous day since the continue, rather than restoring a stale copy', async () => {
    const previous = assignment();
    await db.miningTaxAssignments.put(previous);
    const continued = await continueSession(continuation(previous), () => PRICES);
    if (!continued.ok) throw new Error('continue failed');
    await db.miningTaxAssignments.update(previous.id, { estimatedValue: 1500, taxOwed: 150 });

    await undoContinue(continued.value);

    const after = await db.miningTaxAssignments.get(previous.id);
    expect(after).toMatchObject({ estimatedValue: 1500, taxOwed: 150 });
    expect(after?.groupId).toBeUndefined();
  });

  it('changes nothing when any part of the undo fails', async () => {
    const previous = assignment();
    await db.miningTaxAssignments.put(previous);
    const continued = await continueSession(continuation(previous), () => PRICES);
    if (!continued.ok) throw new Error('continue failed');
    const before = await stored();
    syncMock.scheduleSync.mockClear();
    vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('disk full'));

    const result = await undoContinue(continued.value);

    expect(result).toMatchObject({ ok: false, reason: 'save-failed' });
    expect(await stored()).toEqual(before);
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });
});

describe('unassign', () => {
  it('unassigns every day of a Combined Entry in one write, tombstoning each', async () => {
    const members = [
      assignment({ id: 'a1', groupId: 'g1' }),
      assignment({ id: 'a2', date: '2026-09-05', groupId: 'g1' }),
    ];
    await db.miningTaxAssignments.bulkPut(members);

    const result = await unassign(members);

    expect(result.ok).toBe(true);
    expect(await stored()).toEqual([]);
    expect((await tombstonedIds()).sort()).toEqual(['a1', 'a2']);
    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(1);
  });

  it('remembers the entry so a Default System does not assign it again', async () => {
    const row = assignment({ id: 'a1', override: false });
    await db.miningTaxAssignments.put(row);

    await unassign([row]);

    expect(await loadDefaultOptOuts()).toEqual(new Set([`${CHAR}|2026-09-04|${SYSTEM}`]));
  });

  it('leaves the whole Combined Entry in place when the write fails partway', async () => {
    const members = [
      assignment({ id: 'a1', groupId: 'g1' }),
      assignment({ id: 'a2', date: '2026-09-05', groupId: 'g1' }),
    ];
    await db.miningTaxAssignments.bulkPut(members);
    vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('disk full'));

    const result = await unassign(members);

    expect(result).toMatchObject({ ok: false, reason: 'save-failed' });
    expect(await stored()).toEqual(members);
    expect(await tombstonedIds()).toEqual([]);
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });
});

describe('dismissOwed', () => {
  it('turns each owed day into a dismissal with its ore, leaving no Payee and no tax', async () => {
    const days = [
      assignment({ id: 'a1', date: '2026-09-04', groupId: 'g1', override: false }),
      assignment({ id: 'a2', date: '2026-09-05', groupId: 'g1' }),
    ];
    await db.miningTaxAssignments.bulkPut(days);

    const result = await dismissOwed(days);

    expect(result.ok).toBe(true);
    const rows = (await stored()).sort((a, b) => a.date.localeCompare(b.date));
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.date)).toEqual(['2026-09-04', '2026-09-05']);
    for (const r of rows) {
      expect(r).toMatchObject({
        status: 'dismissed',
        taxOwed: 0,
        oreLines: [{ typeId: ORE, quantity: 100 }],
        estimatedValue: 1000,
      });
      expect(r.payeeId).toBeUndefined();
      expect(r.groupId).toBeUndefined();
    }
    expect((await tombstonedIds()).sort()).toEqual(['a1', 'a2']);
    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(1);
  });

  it('remembers the days so a Default System does not assign them again', async () => {
    const day = assignment({ id: 'a1', override: false });
    await db.miningTaxAssignments.put(day);

    await dismissOwed([day]);

    expect(await loadDefaultOptOuts()).toEqual(new Set([`${CHAR}|2026-09-04|${SYSTEM}`]));
  });

  it('changes nothing when the write fails', async () => {
    const day = assignment({ id: 'a1' });
    await db.miningTaxAssignments.put(day);
    vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('disk full'));

    const result = await dismissOwed([day]);

    expect(result).toMatchObject({ ok: false, reason: 'save-failed' });
    expect(await stored()).toEqual([day]);
  });
});

describe('dismissOrphaned', () => {
  const live: PayeeRecord = {
    id: 'p1',
    characterId: CHAR,
    name: 'Live',
    defaultTaxPct: 10,
    updatedAt: 1,
  };
  const deadLink = {
    id: 'journal:41',
    characterId: CHAR,
    payeeId: 'gone',
    kind: 'journal' as const,
    refId: 41,
    amount: 100,
    paidOn: '2026-09-06',
    source: 'manual' as const,
    updatedAt: 1,
  };
  const linkTombstones = async () =>
    (await readTombstones(tombstoneKey(MINING_TAX_PAYMENT_LINKS, CHAR))).map((t) => t.id);

  beforeEach(async () => {
    await db.payees.put(live);
    await db.miningTaxPaymentLinks.clear();
    await db.miningTaxPaymentLinks.put(deadLink);
  });

  it('dismisses rows of a deleted Payee only, and frees its payments once none are left', async () => {
    const days = [
      assignment({ id: 'a1', date: '2026-09-04', payeeId: 'gone' }),
      assignment({ id: 'a2', date: '2026-09-05', payeeId: 'gone' }),
      assignment({ id: 'a3', date: '2026-09-06', payeeId: 'p1' }),
    ];
    await db.miningTaxAssignments.bulkPut(days);

    const result = await dismissOrphaned(days);
    if (!result.ok) throw new Error('dismiss failed');

    expect(result.value.originals.map((a) => a.id)).toEqual(['a1', 'a2']);
    const rows = await stored();
    expect(rows.find((a) => a.id === 'a3')?.payeeId).toBe('p1');
    expect(
      rows
        .filter((a) => a.status === 'dismissed')
        .map((a) => a.date)
        .sort()
    ).toEqual(['2026-09-04', '2026-09-05']);
    expect(await db.miningTaxPaymentLinks.count()).toBe(0);
    expect(await linkTombstones()).toEqual(['journal:41']);
  });

  it('keeps the payments on the deleted Payee while some of its rows are left', async () => {
    const days = [
      assignment({ id: 'a1', date: '2026-09-04', payeeId: 'gone' }),
      assignment({ id: 'a2', date: '2026-09-05', payeeId: 'gone' }),
    ];
    await db.miningTaxAssignments.bulkPut(days);

    await dismissOrphaned([days[0]!]);

    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('gone');
  });

  it('writes nothing when asked again for rows it already dismissed', async () => {
    const day = assignment({ id: 'a1', payeeId: 'gone' });
    await db.miningTaxAssignments.put(day);
    await dismissOrphaned([day]);

    const again = await dismissOrphaned([day]);

    expect(again.ok && again.value.dismissed).toEqual([]);
    expect(await db.miningTaxAssignments.count()).toBe(1);
  });

  it('undo puts the rows and their payments back', async () => {
    const days = [
      assignment({ id: 'a1', date: '2026-09-04', payeeId: 'gone' }),
      assignment({ id: 'a2', date: '2026-09-05', payeeId: 'gone' }),
    ];
    await db.miningTaxAssignments.bulkPut(days);
    const result = await dismissOrphaned(days);
    if (!result.ok) throw new Error('dismiss failed');

    expect(await undoDismissOrphaned(result.value)).toEqual({ ok: true, value: undefined });

    const rows = (await stored()).sort((a, b) => a.id.localeCompare(b.id));
    expect(rows.map((r) => [r.id, r.payeeId, r.status])).toEqual([
      ['a1', 'gone', days[0]!.status],
      ['a2', 'gone', days[1]!.status],
    ]);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('gone');
    expect(await linkTombstones()).toEqual([]);
  });
});

describe('acceptNewTotal', () => {
  function grown(id: string, date: string): GroupMember {
    const a = assignment({
      id,
      date,
      groupId: 'g1',
      status: 'needs-review',
      paidAt: 5,
      reviewDiff: [{ typeId: ORE, before: 100, after: 150 }],
    });
    return { assignment: a, row: row(entry(date, 150), [a]) };
  }

  it('re-snapshots every grown day of a Combined Entry to its new total', async () => {
    const members = [grown('a1', '2026-09-04'), grown('a2', '2026-09-05')];
    await db.miningTaxAssignments.bulkPut(members.map((m) => m.assignment));

    const result = await acceptNewTotal(members);

    expect(result.ok).toBe(true);
    for (const r of await stored()) {
      expect(r).toMatchObject({ status: 'outstanding', estimatedValue: 1500, taxOwed: 150 });
      expect(r.oreLines).toEqual([{ typeId: ORE, quantity: 150 }]);
      expect(r.reviewDiff).toBeUndefined();
      expect(r.groupId).toBe('g1');
    }
    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(1);
  });

  it('writes nothing when pricing any one day fails', async () => {
    const members = [grown('a1', '2026-09-04'), grown('a2', '2026-09-05')];
    await db.miningTaxAssignments.bulkPut(members.map((m) => m.assignment));
    pricingMock.loadUnitPricesOnDate
      .mockResolvedValueOnce({ prices: PRICES, unpriced: new Set() })
      .mockRejectedValueOnce(new Error('offline'));

    const result = await acceptNewTotal(members);

    expect(result).toMatchObject({ ok: false, reason: 'save-failed' });
    expect(await stored()).toEqual(members.map((m) => m.assignment));
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });
});

describe('uncombine', () => {
  it('takes days out of a Combined Entry without unassigning them', async () => {
    const members = [
      assignment({ id: 'a1', groupId: 'g1' }),
      assignment({ id: 'a2', date: '2026-09-05', groupId: 'g1' }),
    ];
    await db.miningTaxAssignments.bulkPut(members);

    const result = await uncombine(members);

    expect(result.ok).toBe(true);
    const records = await stored();
    expect(records).toHaveLength(2);
    expect(records.every((r) => r.groupId === undefined && r.payeeId === 'p1')).toBe(true);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
  });
});

describe('every action', () => {
  it('schedules one sync per character it touched, after the write', async () => {
    const mine = assignment({ id: 'a1' });
    const theirs = assignment({ id: 'b1', characterId: 2 });
    await db.miningTaxAssignments.bulkPut([mine, theirs]);

    await unassign([mine, theirs]);

    expect(syncMock.scheduleSync).toHaveBeenCalledTimes(2);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(2, {
      collections: ['miningTaxAssignments', 'payees'],
    });
  });

  it('writes and syncs nothing for an empty selection', async () => {
    expect(await dismiss([])).toEqual({ ok: true, value: [] });
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });

  it('turns a refused double claim into already-assigned, and any other error into save-failed', async () => {
    const input = {
      characterId: CHAR,
      date: '2026-09-04',
      solarSystemId: SYSTEM,
      payeeId: 'p1',
      oreLines: [{ typeId: ORE, quantity: 100 }],
      entryOreLines: [{ typeId: ORE, quantity: 100 }],
      taxPct: 10,
      estimatedValue: 1000,
      taxOwed: 100,
    };
    expect((await assign(input)).ok).toBe(true);
    expect(await assign(input)).toMatchObject({ ok: false, reason: 'already-assigned' });

    vi.spyOn(db.miningTaxAssignments, 'bulkPut').mockRejectedValueOnce(new Error('disk full'));
    const failed = await combine(
      [
        {
          characterId: CHAR,
          date: '2026-09-06',
          solarSystemId: SYSTEM,
          assignment: null,
          oreLines: [{ typeId: ORE, quantity: 1 }],
        },
      ],
      'p1',
      10,
      () => PRICES
    );
    expect(failed).toMatchObject({ ok: false, reason: 'save-failed' });
    expect(failed.ok === false && failed.cause).toBeInstanceOf(Error);
  });
});

describe('deletePayee', () => {
  const payeeA: PayeeRecord = {
    id: 'p1',
    characterId: CHAR,
    name: 'A',
    defaultTaxPct: 10,
    updatedAt: 1,
  };
  const payeeB: PayeeRecord = {
    id: 'p2',
    characterId: CHAR,
    name: 'B',
    defaultTaxPct: 10,
    updatedAt: 1,
  };
  const payment: MiningTaxAssignmentRecord['payment'] = {
    paymentId: 'pay1',
    paidOn: '2026-09-06',
    method: 'donation',
    amount: 100,
  };

  const paidDay = assignment({ id: 'g1', groupId: 'g', status: 'paid', payment });
  const owedDay = assignment({ id: 'g2', groupId: 'g', date: '2026-09-05' });
  const linkOfA = (payeeId = 'p1') => ({
    id: 'journal:41',
    characterId: CHAR,
    payeeId,
    kind: 'journal' as const,
    refId: 41,
    amount: 100,
    paidOn: '2026-09-06',
    source: 'manual' as const,
    updatedAt: 1,
  });

  beforeEach(async () => {
    await db.payees.bulkPut([payeeA, payeeB]);
    await db.miningTaxPaymentLinks.clear();
  });

  it('moves every day of a Combined Entry with an owed day, and coalesce leaves it whole', async () => {
    await db.miningTaxAssignments.bulkPut([paidDay, owedDay]);
    await db.miningTaxPaymentLinks.put(linkOfA());

    expect(await deletePayee(payeeA, 'p2')).toEqual({ ok: true, value: undefined });

    const after = await stored();
    expect(after.map((a) => [a.id, a.payeeId, a.status, a.groupId])).toEqual(
      expect.arrayContaining([
        ['g1', 'p2', 'outstanding', 'g'],
        ['g2', 'p2', 'outstanding', 'g'],
      ])
    );
    expect(await db.payees.get('p1')).toBeUndefined();
    expect((await readTombstones(tombstoneKey(PAYEES, CHAR))).map((t) => t.id)).toEqual(['p1']);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p2');

    await coalesceAssignments(CHAR);
    expect((await stored()).every((a) => a.groupId === 'g')).toBe(true);
  });

  it('moves every entry, paid history included, and the payments with them', async () => {
    const standalonePaid = assignment({ id: 's1', date: '2026-08-01' });
    const settledGroup = [
      assignment({ id: 'h1', groupId: 'h', date: '2026-08-02' }),
      assignment({ id: 'h2', groupId: 'h', date: '2026-08-03' }),
    ];
    await db.miningTaxAssignments.bulkPut([standalonePaid, ...settledGroup, owedDay]);
    await db.miningTaxPaymentLinks.put({ ...linkOfA(), amount: 300 });

    expect((await deletePayee(payeeA, 'p2')).ok).toBe(true);

    const payeeOf = new Map((await stored()).map((a) => [a.id, a.payeeId]));
    expect(Object.fromEntries(payeeOf)).toEqual({ s1: 'p2', h1: 'p2', h2: 'p2', g2: 'p2' });
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p2');
  });

  it('stamps the moved entries with the new Payee’s EVE entity', async () => {
    await db.payees.put({ ...payeeB, entityId: 98000009, entityKind: 'corporation' });
    await db.miningTaxAssignments.bulkPut([assignment({ id: 's1', payeeEntityId: 5 })]);
    expect((await deletePayee(payeeA, 'p2')).ok).toBe(true);
    expect((await stored())[0]).toMatchObject({ payeeId: 'p2', payeeEntityId: 98000009 });
  });

  it('changes nothing and syncs nothing when the Payee delete fails after the move', async () => {
    await db.miningTaxAssignments.bulkPut([paidDay, owedDay]);
    vi.spyOn(db.payees, 'delete').mockRejectedValueOnce(new Error('disk full'));

    expect(await deletePayee(payeeA, 'p2')).toMatchObject({ ok: false, reason: 'save-failed' });

    expect((await stored()).every((a) => a.payeeId === 'p1')).toBe(true);
    expect(await db.payees.get('p1')).toEqual(payeeA);
    expect(await readTombstones(tombstoneKey(PAYEES, CHAR))).toEqual([]);
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });

  it('re-points the links to the rest of a merged Payee when its primary record is deleted', async () => {
    const alt: PayeeRecord = { ...payeeA, id: 'p9', characterId: 2 };
    await db.payees.put(alt);
    await db.miningTaxPaymentLinks.put(linkOfA());
    expect((await deletePayee(payeeA)).ok).toBe(true);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p9');
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxPaymentLinks'],
    });
  });

  it('refuses to delete a Payee that still holds entries with nowhere to move them', async () => {
    await db.miningTaxAssignments.bulkPut([owedDay]);

    expect(await deletePayee(payeeA)).toMatchObject({ ok: false, reason: 'save-failed' });

    expect((await stored())[0].payeeId).toBe('p1');
    expect(await db.payees.get('p1')).toEqual(payeeA);
  });

  it('moves the entries to the rest of a merged Payee when no target is given', async () => {
    const alt: PayeeRecord = { ...payeeA, id: 'p9', characterId: 2 };
    await db.payees.put(alt);
    await db.miningTaxAssignments.bulkPut([owedDay]);
    expect((await deletePayee(payeeA)).ok).toBe(true);
    expect((await stored())[0].payeeId).toBe('p9');
  });

  it('refuses to delete a Payee whose payments have nowhere to go', async () => {
    await db.miningTaxPaymentLinks.put(linkOfA());

    expect(await deletePayee(payeeA)).toMatchObject({ ok: false, reason: 'save-failed' });

    expect(await db.payees.get('p1')).toEqual(payeeA);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p1');
  });

  it('deletes a Payee that holds no entries', async () => {
    expect((await deletePayee(payeeA)).ok).toBe(true);
    expect(await db.payees.get('p1')).toBeUndefined();
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
  });
});

describe('changePayee', () => {
  const POLICE = 98000001;
  const police: PayeeRecord = {
    id: 'police-a',
    characterId: CHAR,
    name: 'Police',
    defaultTaxPct: 8,
    entityId: POLICE,
    entityKind: 'corporation',
    updatedAt: 1,
  };
  const policeB: PayeeRecord = { ...police, id: 'police-b', characterId: 2 };
  const deadLink = {
    id: 'journal:41',
    characterId: 3,
    payeeId: 'dead',
    kind: 'journal' as const,
    refId: 41,
    amount: 100,
    paidOn: '2026-09-06',
    source: 'auto' as const,
    updatedAt: 1,
  };

  beforeEach(async () => {
    await db.miningTaxPaymentLinks.clear();
    await db.payees.bulkPut([police, policeB]);
  });

  it('moves orphaned rows with their payments, so paid rows stay paid', async () => {
    const orphan = assignment({ id: 'o1', payeeId: 'dead', taxPct: 10, taxOwed: 100 });
    await db.miningTaxAssignments.put(orphan);
    await db.miningTaxPaymentLinks.put(deadLink);

    const result = await changePayee(police, { assignments: [orphan] });

    expect(result.ok).toBe(true);
    const [moved] = await stored();
    expect(moved).toMatchObject({
      payeeId: 'police-a',
      payeeEntityId: POLICE,
      taxPct: 10,
      taxOwed: 100,
    });
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('police-a');
    expect((await loadPayeeRunningAccounts()).isPaid(moved)).toBe(true);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(CHAR, {
      collections: ['miningTaxAssignments', 'payees'],
    });
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(3, {
      collections: ['miningTaxPaymentLinks'],
    });
  });

  it('gives each character’s rows to its own record of the Payee', async () => {
    const mine = assignment({ id: 'o1', payeeId: 'dead' });
    const theirs = assignment({ id: 'o2', characterId: 2, payeeId: 'dead' });
    const stranger = assignment({ id: 'o3', characterId: 7, payeeId: 'dead' });
    await db.miningTaxAssignments.bulkPut([mine, theirs, stranger]);

    expect((await changePayee(policeB, { assignments: [mine, theirs, stranger] })).ok).toBe(true);

    const payeeOf = Object.fromEntries((await stored()).map((a) => [a.id, a.payeeId]));
    expect(payeeOf).toEqual({ o1: 'police-a', o2: 'police-b', o3: 'police-a' });
  });

  it('leaves a live Payee’s payments with that Payee', async () => {
    await db.payees.put({
      id: 'p1',
      characterId: CHAR,
      name: 'A',
      defaultTaxPct: 10,
      updatedAt: 1,
    });
    const live = assignment({ id: 'l1', payeeId: 'p1' });
    await db.miningTaxAssignments.put(live);
    await db.miningTaxPaymentLinks.put({ ...deadLink, payeeId: 'p1' });

    expect((await changePayee(police, { assignments: [live] })).ok).toBe(true);

    expect((await stored())[0].payeeId).toBe('police-a');
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('p1');
  });

  it('moves from the stored record, not the displayed one', async () => {
    const storedRow = assignment({ id: 'o1', payeeId: 'dead', status: 'needs-review' });
    await db.miningTaxAssignments.put(storedRow);

    await changePayee(police, { assignments: [{ ...storedRow, status: 'paid' }] });

    expect((await stored())[0].status).toBe('needs-review');
  });

  it('assigns unassigned ore to the Payee as part of the same change', async () => {
    const result = await changePayee(police, {
      assignments: [],
      create: [
        {
          characterId: 2,
          date: '2026-09-07',
          solarSystemId: SYSTEM,
          oreLines: [{ typeId: ORE, quantity: 10 }],
          taxPct: 8,
          estimatedValue: 100,
          taxOwed: 8,
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(await stored()).toEqual([
      expect.objectContaining({ characterId: 2, payeeId: 'police-b', payeeEntityId: POLICE }),
    ]);
  });

  it('leaves rows whose Payee exists when it only recovers a deleted Payee’s rows', async () => {
    await db.payees.put({ ...police, id: 'p1', name: 'A', entityId: undefined });
    const live = assignment({ id: 'l1', payeeId: 'p1' });
    const orphan = assignment({ id: 'o1', payeeId: 'dead', date: '2026-09-05' });
    await db.miningTaxAssignments.bulkPut([live, orphan]);

    const result = await changePayee(policeB, {
      assignments: [live, orphan],
      onlyDeletedPayees: true,
    });

    if (!result.ok) throw new Error('change failed');
    const payeeOf = Object.fromEntries((await stored()).map((a) => [a.id, a.payeeId]));
    expect(payeeOf).toEqual({ l1: 'p1', o1: 'police-a' });
    expect(result.value.originals.map((a) => a.id)).toEqual(['o1']);
    expect(result.value.deletedPayeeIds).toEqual(['dead']);
  });

  it('takes only the payments made to the new Payee when some of a deleted Payee’s rows stay', async () => {
    const toPolice = assignment({ id: 'o1', payeeId: 'dead' });
    const toOther = assignment({ id: 'o2', payeeId: 'dead', date: '2026-09-05' });
    await db.miningTaxAssignments.bulkPut([toPolice, toOther]);
    await db.miningTaxPaymentLinks.bulkPut([
      deadLink,
      { ...deadLink, id: 'journal:42', refId: 42 },
    ]);

    const result = await changePayee(police, {
      assignments: [toPolice],
      payments: [
        { key: 'journal:41', counterpartyId: POLICE },
        { key: 'journal:42', counterpartyId: 98000002 },
      ],
    });

    expect(result.ok).toBe(true);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('police-a');
    expect((await db.miningTaxPaymentLinks.get('journal:42'))?.payeeId).toBe('dead');
  });

  it('gives growth back to the paid collector when the change is undone', async () => {
    await db.payees.put({ ...police, id: 'p1', name: 'A', entityId: undefined });
    const collector = assignment({ id: 'c1', payeeId: 'p1', collectsGrowth: true });
    await db.miningTaxAssignments.put(collector);
    await db.miningTaxPaymentLinks.put({ ...deadLink, characterId: CHAR, payeeId: 'p1' });
    const result = await changePayee(police, {
      assignments: [],
      create: [
        {
          characterId: CHAR,
          date: collector.date,
          solarSystemId: SYSTEM,
          oreLines: [{ typeId: ORE + 1, quantity: 10 }],
          taxPct: 8,
          estimatedValue: 100,
          taxOwed: 8,
        },
      ],
    });
    if (!result.ok) throw new Error('change failed');
    expect((await db.miningTaxAssignments.get('c1'))?.collectsGrowth).toBeUndefined();

    expect((await undoPayeeChange(result.value)).ok).toBe(true);

    expect(await stored()).toEqual([expect.objectContaining({ id: 'c1', collectsGrowth: true })]);
  });

  it('undoes the whole change: rows, payments and created assignments', async () => {
    const orphan = assignment({ id: 'o1', payeeId: 'dead' });
    await db.miningTaxAssignments.put(orphan);
    await db.miningTaxPaymentLinks.put(deadLink);
    const result = await changePayee(police, {
      assignments: [orphan],
      create: [
        {
          characterId: CHAR,
          date: '2026-09-07',
          solarSystemId: SYSTEM,
          oreLines: [{ typeId: ORE, quantity: 10 }],
          taxPct: 8,
          estimatedValue: 100,
          taxOwed: 8,
        },
      ],
    });
    if (!result.ok) throw new Error('change failed');

    expect((await undoPayeeChange(result.value)).ok).toBe(true);

    expect((await stored()).map((a) => [a.id, a.payeeId])).toEqual([['o1', 'dead']]);
    expect((await db.miningTaxPaymentLinks.get('journal:41'))?.payeeId).toBe('dead');
  });
});

describe('fixClosedDay', () => {
  const planClosedDayFix = (day: ClosedDay) => planWith(day, new Set());
  const CORP = 98000001;
  const dayOf = (
    allocations: MiningTaxAssignmentRecord[],
    share: number,
    ownPayeeIds = ['own']
  ): ClosedDay => ({
    characterId: CHAR,
    date: '2026-09-04',
    solarSystemId: SYSTEM,
    oreLines: [{ typeId: ORE, quantity: 100 }],
    allocations: allocations.map((a) => ({
      id: a.id,
      payeeId: a.payeeId ?? '',
      taxPct: a.taxPct,
      oreLines: a.oreLines,
      status: a.status,
    })),
    books: [
      {
        corporationId: CORP,
        minerId: `solo:${CHAR}`,
        ownPayeeIds,
        share: [{ typeId: ORE, quantity: share }],
        taxPct: 10,
        unitPrices: { [ORE]: 100 },
        oreForm: 'compressed',
        moneyApplied: false,
      },
    ],
  });

  beforeEach(async () => {
    await db.miningTaxRecordChanges.clear();
  });

  it('shrinks the corp Assignment to the book, frees the rest, and saves one Record Change', async () => {
    const corp = assignment({ id: 'c', payeeId: 'own', taxPct: 12, rawOrePriced: true });
    await db.miningTaxAssignments.put(corp);
    const plan = planClosedDayFix(dayOf([corp], 60));

    const result = await fixClosedDay(plan, 'autoFix', '2026-09-06T00:00:00Z');

    expect(result.ok).toBe(true);
    const [saved] = await stored();
    expect(saved).toMatchObject({
      id: 'c',
      oreLines: [{ typeId: ORE, quantity: 60 }],
      taxPct: 10,
      estimatedValue: 6000,
      taxOwed: 600,
      releasedTypeIds: [ORE],
      status: 'outstanding',
    });
    expect(saved!.rawOrePriced).toBeUndefined();
    const grown = computeOwnership([{ typeId: ORE, quantity: 130 }], await stored());
    expect(grown.ownedLines.get('c')).toEqual([{ typeId: ORE, quantity: 60 }]);
    expect(grown.released).toEqual([{ typeId: ORE, quantity: 70 }]);
    const changes = await db.miningTaxRecordChanges.toArray();
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      characterId: CHAR,
      reason: 'autoFix',
      at: '2026-09-06T00:00:00Z',
      date: '2026-09-04',
      corporationId: CORP,
      minerId: `solo:${CHAR}`,
      assignments: [
        {
          assignmentId: 'c',
          before: { payeeId: 'own', taxPct: 12, taxOwed: 100 },
          after: { payeeId: 'own', taxPct: 10, taxOwed: 600 },
        },
      ],
    });

    const again = await fixClosedDay(plan, 'autoFix');
    expect(again).toEqual({ ok: true, value: { change: null, stale: true, originals: [] } });
    expect(await db.miningTaxRecordChanges.count()).toBe(1);
  });

  it('moves ore from another split, priced at that Payee, into the corp Assignment', async () => {
    const corp = assignment({ id: 'c', payeeId: 'own', oreLines: [{ typeId: ORE, quantity: 40 }] });
    const other = assignment({
      id: 'x',
      payeeId: 'buddy',
      oreLines: [{ typeId: ORE, quantity: 60 }],
    });
    await db.miningTaxAssignments.bulkPut([corp, other]);

    const result = await fixClosedDay(planClosedDayFix(dayOf([corp, other], 70)), 'autoFix');

    expect(result.ok && result.value.change?.reason).toBe('autoFix');
    const byId = new Map((await stored()).map((a) => [a.id, a]));
    expect(byId.get('c')).toMatchObject({
      oreLines: [{ typeId: ORE, quantity: 70 }],
      taxOwed: 700,
    });
    expect(byId.get('x')).toMatchObject({
      oreLines: [{ typeId: ORE, quantity: 30 }],
      estimatedValue: 300,
      taxOwed: 30,
      releasedTypeIds: [ORE],
    });
  });

  it('keeps a Default-made split a Default one after taking ore from it', async () => {
    const corp = assignment({ id: 'c', payeeId: 'own', oreLines: [{ typeId: ORE, quantity: 40 }] });
    const other = assignment({
      id: 'x',
      payeeId: 'buddy',
      override: false,
      oreLines: [{ typeId: ORE, quantity: 60 }],
    });
    await db.miningTaxAssignments.bulkPut([corp, other]);

    await fixClosedDay(planClosedDayFix(dayOf([corp, other], 70)), 'autoFix');

    expect((await db.miningTaxAssignments.get('x'))?.override).toBe(false);
  });

  it('creates the corp Assignment when the miner listed none for it', async () => {
    const other = assignment({ id: 'x', payeeId: 'buddy' });
    await db.miningTaxAssignments.put(other);

    const result = await fixClosedDay(planClosedDayFix(dayOf([other], 60)), 'autoFix');

    expect(result.ok).toBe(true);
    const created = (await stored()).find((a) => a.id !== 'x');
    expect(created).toMatchObject({
      payeeId: 'own',
      oreLines: [{ typeId: ORE, quantity: 60 }],
      taxPct: 10,
      taxOwed: 600,
      status: 'outstanding',
      releasedTypeIds: [ORE],
    });
    const [change] = await db.miningTaxRecordChanges.toArray();
    expect(change!.assignments).toEqual([
      expect.objectContaining({ assignmentId: 'x' }),
      expect.objectContaining({ assignmentId: created!.id, before: null }),
    ]);
  });

  it('writes nothing when the stored records moved on since the plan', async () => {
    const corp = assignment({ id: 'c', payeeId: 'own' });
    const plan = planClosedDayFix(dayOf([corp], 60));
    await db.miningTaxAssignments.put({ ...corp, oreLines: [{ typeId: ORE, quantity: 80 }] });

    expect(await fixClosedDay(plan, 'autoFix')).toEqual({
      ok: true,
      value: { change: null, stale: true, originals: [] },
    });
    expect((await stored())[0]!.oreLines).toEqual([{ typeId: ORE, quantity: 80 }]);
    expect(await db.miningTaxRecordChanges.count()).toBe(0);
  });
  it('undoes Fix my records: brings back every Assignment as it was and saves an undo Record Change', async () => {
    const corp = assignment({
      id: 'c',
      payeeId: 'own',
      oreLines: [{ typeId: ORE, quantity: 40 }],
    });
    const other = assignment({
      id: 'x',
      payeeId: 'buddy',
      oreLines: [{ typeId: ORE, quantity: 60 }],
    });
    await db.miningTaxAssignments.bulkPut([corp, other]);
    const fixed = await fixClosedDay(
      planClosedDayFix(dayOf([corp, other], 100)),
      'fixMyRecords',
      '2026-09-06T00:00:00Z'
    );
    expect(fixed.ok && fixed.value.change?.reason).toBe('fixMyRecords');
    expect((await stored()).map((a) => a.id)).toEqual(['c']);
    if (!fixed.ok || !fixed.value.change) throw new Error('not fixed');

    const undone = await undoClosedDayFix(
      CHAR,
      fixed.value.change,
      fixed.value.originals,
      '2026-09-06T00:01:00Z'
    );

    expect(undone).toMatchObject({ ok: true, value: { stale: false } });
    const byId = new Map((await stored()).map((a) => [a.id, a]));
    expect(byId.get('c')).toMatchObject({ oreLines: corp.oreLines, taxOwed: corp.taxOwed });
    expect(byId.get('x')).toMatchObject({ oreLines: other.oreLines });
    expect(await tombstonedIds()).toEqual([]);
    const changes = await db.miningTaxRecordChanges.toArray();
    expect(changes.map((c) => c.reason).sort()).toEqual(['fixMyRecords', 'undo']);
    const undo = changes.find((c) => c.reason === 'undo')!;
    expect(undo.assignments?.find((a) => a.assignmentId === 'x')).toMatchObject({
      before: null,
      after: { payeeId: 'buddy' },
    });
  });

  it('removes an Assignment Fix my records created when it is undone', async () => {
    const other = assignment({ id: 'x', payeeId: 'buddy' });
    await db.miningTaxAssignments.put(other);
    const fixed = await fixClosedDay(planClosedDayFix(dayOf([other], 60)), 'fixMyRecords');
    if (!fixed.ok || !fixed.value.change) throw new Error('not fixed');

    await undoClosedDayFix(CHAR, fixed.value.change, fixed.value.originals);

    expect((await stored()).map((a) => a.id)).toEqual(['x']);
    expect((await stored())[0]).toMatchObject({ oreLines: other.oreLines });
  });

  it('does not undo over a change made since the fix', async () => {
    const corp = assignment({ id: 'c', payeeId: 'own' });
    await db.miningTaxAssignments.put(corp);
    const fixed = await fixClosedDay(planClosedDayFix(dayOf([corp], 60)), 'fixMyRecords');
    if (!fixed.ok || !fixed.value.change) throw new Error('not fixed');
    const now = (await db.miningTaxAssignments.get('c'))!;
    await db.miningTaxAssignments.put({ ...now, taxPct: 3 });

    expect(await undoClosedDayFix(CHAR, fixed.value.change, fixed.value.originals)).toEqual({
      ok: true,
      value: { change: null, stale: true, originals: [] },
    });
    expect((await db.miningTaxAssignments.get('c'))!.taxPct).toBe(3);
  });
});
