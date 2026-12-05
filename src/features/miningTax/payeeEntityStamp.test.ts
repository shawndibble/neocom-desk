import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type MiningTaxAssignmentRecord, type PayeeRecord } from '@/db';
import { restampedAssignments, stampPayeeEntities } from './payeeEntityStamp';

const syncMock = vi.hoisted(() => ({ scheduleSync: vi.fn() }));
vi.mock('@/sync', () => syncMock);

const POLICE = 98000001;

function record(overrides: Partial<MiningTaxAssignmentRecord> = {}): MiningTaxAssignmentRecord {
  return {
    id: 'a1',
    characterId: 1,
    date: '2026-09-04',
    solarSystemId: 1,
    payeeId: 'p1',
    oreLines: [{ typeId: 45490, quantity: 100 }],
    taxPct: 10,
    estimatedValue: 1000,
    taxOwed: 100,
    status: 'outstanding',
    updatedAt: 1,
    ...overrides,
  };
}

function payee(overrides: Partial<PayeeRecord> = {}): PayeeRecord {
  return {
    id: 'p1',
    characterId: 1,
    name: 'Police',
    defaultTaxPct: 10,
    entityId: POLICE,
    entityKind: 'corporation',
    updatedAt: 1,
    ...overrides,
  };
}

describe('restampedAssignments', () => {
  it('stamps the payee’s entity on a row that lacks it', () => {
    expect(restampedAssignments([record()], [payee()], 50)).toEqual([
      record({ payeeEntityId: POLICE, updatedAt: 50 }),
    ]);
  });

  it('restamps a row when its payee was linked to another entity', () => {
    const out = restampedAssignments([record({ payeeEntityId: 5 })], [payee()], 50);
    expect(out.map((a) => a.payeeEntityId)).toEqual([POLICE]);
  });

  it('drops the stamp when the payee has no entity', () => {
    const out = restampedAssignments(
      [record({ payeeEntityId: POLICE })],
      [payee({ entityId: undefined, entityKind: undefined })],
      50
    );
    expect(out).toHaveLength(1);
    expect(out[0]).not.toHaveProperty('payeeEntityId');
  });

  it('leaves rows already stamped, rows with no payee and rows whose payee is gone', () => {
    expect(
      restampedAssignments(
        [
          record({ id: 'same', payeeEntityId: POLICE }),
          record({ id: 'none', payeeId: undefined, status: 'dismissed' }),
          record({ id: 'gone', payeeId: 'dead', payeeEntityId: POLICE }),
          record({ id: 'gone-unstamped', payeeId: 'dead' }),
        ],
        [payee()],
        50
      )
    ).toEqual([]);
  });
});

describe('stampPayeeEntities', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.miningTaxAssignments.clear();
    await db.payees.clear();
  });

  it('stamps stored rows across characters, keeps their paid marks, and syncs each character', async () => {
    const payment = {
      paymentId: 'x',
      paidOn: '2026-09-05',
      method: 'donation' as const,
      amount: 100,
    };
    await db.payees.put(payee({ characterId: 1 }));
    await db.miningTaxAssignments.bulkPut([
      record({ id: 'a1', characterId: 1 }),
      record({ id: 'a2', characterId: 2, status: 'paid', payment }),
      record({ id: 'a3', characterId: 3, payeeEntityId: POLICE }),
    ]);

    await stampPayeeEntities();

    const stored = await db.miningTaxAssignments.toArray();
    expect(stored.map((a) => a.payeeEntityId)).toEqual([POLICE, POLICE, POLICE]);
    expect(stored.find((a) => a.id === 'a2')).toMatchObject({ status: 'paid', payment });
    expect(syncMock.scheduleSync.mock.calls.map((c) => c[0]).sort()).toEqual([1, 2]);
    expect(syncMock.scheduleSync).toHaveBeenCalledWith(1, {
      collections: ['miningTaxAssignments'],
    });
  });

  it('writes nothing when every row is already stamped', async () => {
    await db.payees.put(payee());
    await db.miningTaxAssignments.put(record({ payeeEntityId: POLICE }));
    await stampPayeeEntities();
    expect(syncMock.scheduleSync).not.toHaveBeenCalled();
  });
});
