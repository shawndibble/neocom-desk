import { describe, expect, it } from 'vitest';
import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { corpPayeeId } from './corpBook/corpRows';
import {
  autoReconnects,
  findOrphanGroups,
  linkRecipient,
  ownerOf,
  paymentRecipients,
  type OrphanEvidence,
} from './orphanedPayees';
import { payeeForCharacter } from './payeeGroups';

const CHAR_A = 1;
const CHAR_B = 2;
const POLICE = 98000001;
const OTHER_CORP = 98000002;

function assignment(overrides: Partial<MiningTaxAssignmentRecord> = {}): MiningTaxAssignmentRecord {
  return {
    id: 'a1',
    characterId: CHAR_A,
    date: '2026-09-04',
    solarSystemId: 1,
    payeeId: 'dead',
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
    characterId: CHAR_A,
    name: 'Plenitude Highsec Police',
    defaultTaxPct: 10,
    updatedAt: 1,
    ...overrides,
  };
}

function link(overrides: Partial<PayeePaymentLink> = {}): PayeePaymentLink {
  return {
    payeeId: 'dead',
    kind: 'journal',
    refId: 500,
    amount: 100,
    paidOn: '2026-09-05',
    source: 'auto',
    ...overrides,
  };
}

function evidence(overrides: Partial<OrphanEvidence> = {}): OrphanEvidence {
  return {
    assignments: [assignment()],
    payees: [],
    links: [],
    payments: [],
    ...overrides,
  };
}

describe('findOrphanGroups', () => {
  it('ignores rows whose payee still exists, rows with no payee and Corp Tax Book payees', () => {
    const groups = findOrphanGroups(
      evidence({
        assignments: [
          assignment({ id: 'live', payeeId: 'p1' }),
          assignment({ id: 'none', payeeId: undefined, status: 'dismissed' }),
          assignment({ id: 'book', payeeId: corpPayeeId(POLICE) }),
        ],
        payees: [payee()],
      })
    );
    expect(groups).toEqual([]);
  });

  it('treats a payee held by another character as existing', () => {
    const groups = findOrphanGroups(
      evidence({
        assignments: [assignment({ characterId: CHAR_A, payeeId: 'p-b' })],
        payees: [payee({ id: 'p-b', characterId: CHAR_B })],
      })
    );
    expect(groups).toEqual([]);
  });

  it('reads the recipient off the dead payee’s journal link and finds the existing payee for it', () => {
    const existing = payee({ id: 'p1', entityId: POLICE, entityKind: 'corporation' });
    const [group] = findOrphanGroups(
      evidence({
        payees: [existing],
        links: [link({ kind: 'journal', refId: 500 })],
        payments: [{ key: 'journal:500', counterpartyId: POLICE }],
      })
    );
    expect(group.payeeId).toBe('dead');
    expect(group.assignments.map((a) => a.id)).toEqual(['a1']);
    expect(group.target).toEqual({ kind: 'payee', entityId: POLICE, payees: [existing] });
  });

  it('follows a legacy link’s refs to the made payments', () => {
    const [group] = findOrphanGroups(
      evidence({
        links: [
          link({
            kind: 'legacy',
            refId: 'pay-1',
            refs: [{ kind: 'contract', refId: 77 }],
          }),
        ],
        payments: [{ key: 'contract:77', counterpartyId: POLICE }],
      })
    );
    expect(group.target).toEqual({ kind: 'needs-payee', entityId: POLICE });
  });

  it('falls back to a row’s own legacy payment links', () => {
    const [group] = findOrphanGroups(
      evidence({
        assignments: [
          assignment({
            status: 'paid',
            payment: {
              paymentId: 'x',
              paidOn: '2026-09-05',
              method: 'donation',
              amount: 100,
              journalLinks: [{ refId: 9, source: 'auto' }],
            },
          }),
        ],
        payments: [{ key: 'journal:9', counterpartyId: POLICE }],
      })
    );
    expect(group.target).toEqual({ kind: 'needs-payee', entityId: POLICE });
  });

  it('is unmatched when the payments went to more than one recipient', () => {
    const [group] = findOrphanGroups(
      evidence({
        links: [link({ refId: 1 }), link({ refId: 2 })],
        payments: [
          { key: 'journal:1', counterpartyId: POLICE },
          { key: 'journal:2', counterpartyId: OTHER_CORP },
        ],
      })
    );
    expect(group.target).toEqual({ kind: 'unmatched' });
  });

  it('is unmatched with no links, and skips links whose payment is not loaded', () => {
    expect(findOrphanGroups(evidence())[0].target).toEqual({ kind: 'unmatched' });
    const [group] = findOrphanGroups(
      evidence({
        links: [link({ refId: 1 }), link({ refId: 2 })],
        payments: [{ key: 'journal:1', counterpartyId: POLICE }],
      })
    );
    expect(group.target).toEqual({ kind: 'needs-payee', entityId: POLICE });
  });

  it('ignores links that belong to other payees', () => {
    const [group] = findOrphanGroups(
      evidence({
        links: [link({ payeeId: 'p9', refId: 1 })],
        payments: [{ key: 'journal:1', counterpartyId: POLICE }],
      })
    );
    expect(group.target).toEqual({ kind: 'unmatched' });
  });

  it('prefers the stamped payee entity over the payment route', () => {
    const [group] = findOrphanGroups(
      evidence({
        assignments: [assignment({ payeeEntityId: POLICE })],
        links: [link({ refId: 1 })],
        payments: [{ key: 'journal:1', counterpartyId: OTHER_CORP }],
      })
    );
    expect(group.target).toEqual({ kind: 'needs-payee', entityId: POLICE });
  });

  it('is unmatched when stamped rows disagree', () => {
    const [group] = findOrphanGroups(
      evidence({
        assignments: [
          assignment({ id: 'a1', payeeEntityId: POLICE }),
          assignment({ id: 'a2', payeeEntityId: OTHER_CORP }),
        ],
      })
    );
    expect(group.target).toEqual({ kind: 'unmatched' });
  });

  it('lists every payee linked to the recipient, the group primary first', () => {
    const b = payee({
      id: 'p-b',
      characterId: CHAR_B,
      entityId: POLICE,
      entityKind: 'corporation',
    });
    const a = payee({
      id: 'p-a',
      characterId: CHAR_A,
      entityId: POLICE,
      entityKind: 'corporation',
    });
    const [group] = findOrphanGroups(
      evidence({ assignments: [assignment({ payeeEntityId: POLICE })], payees: [b, a] })
    );
    expect(group.target).toEqual({ kind: 'payee', entityId: POLICE, payees: [a, b] });
  });

  it('reports the tax % the rows share, or null when they differ', () => {
    const shared = findOrphanGroups(
      evidence({ assignments: [assignment({ id: 'a1' }), assignment({ id: 'a2' })] })
    );
    expect(shared[0].taxPct).toBe(10);
    const mixed = findOrphanGroups(
      evidence({ assignments: [assignment({ id: 'a1' }), assignment({ id: 'a2', taxPct: 5 })] })
    );
    expect(mixed[0].taxPct).toBeNull();
  });

  it('groups rows by their dead payee', () => {
    const groups = findOrphanGroups(
      evidence({
        assignments: [
          assignment({ id: 'a1', payeeId: 'dead-1' }),
          assignment({ id: 'a2', payeeId: 'dead-2' }),
          assignment({ id: 'a3', payeeId: 'dead-1' }),
        ],
      })
    );
    expect(groups.map((g) => [g.payeeId, g.assignments.map((a) => a.id)])).toEqual([
      ['dead-1', ['a1', 'a3']],
      ['dead-2', ['a2']],
    ]);
  });
});

describe('payeeForCharacter', () => {
  const a = payee({ id: 'p-a', characterId: CHAR_A });
  const b = payee({ id: 'p-b', characterId: CHAR_B });

  it('picks the character’s own payee', () => {
    expect(payeeForCharacter([a, b], CHAR_B)).toBe(b);
  });

  it('falls back to the first (primary) payee', () => {
    expect(payeeForCharacter([a, b], 3)).toBe(a);
  });
});

describe('linkRecipient', () => {
  const recipients = paymentRecipients([
    { key: 'journal:1', counterpartyId: POLICE },
    { key: 'journal:2', counterpartyId: OTHER_CORP },
  ]);
  const link = (overrides: Partial<PayeePaymentLink>): PayeePaymentLink => ({
    payeeId: 'dead',
    kind: 'journal',
    refId: 1,
    amount: 100,
    paidOn: '2026-09-06',
    source: 'auto',
    ...overrides,
  });

  it('names who a linked payment went to', () => {
    expect(linkRecipient(link({}), recipients)).toBe(POLICE);
  });

  it('reads the payments a legacy link was rebuilt from', () => {
    const legacy = link({ kind: 'legacy', refId: 9, refs: [{ kind: 'journal', refId: 2 }] });
    expect(linkRecipient(legacy, recipients)).toBe(OTHER_CORP);
  });

  it('knows no recipient for an unloaded or a split payment', () => {
    expect(linkRecipient(link({ refId: 3 }), recipients)).toBeUndefined();
    const split = link({
      kind: 'legacy',
      refId: 9,
      refs: [
        { kind: 'journal', refId: 1 },
        { kind: 'journal', refId: 2 },
      ],
    });
    expect(linkRecipient(split, recipients)).toBeUndefined();
  });
});

describe('autoReconnects', () => {
  const existing = payee({ id: 'p1', entityId: POLICE, entityKind: 'corporation' });
  const groups = findOrphanGroups(
    evidence({
      assignments: [
        assignment({ id: 'a1', payeeId: 'dead-1', payeeEntityId: POLICE }),
        assignment({ id: 'a2', payeeId: 'dead-2', payeeEntityId: OTHER_CORP }),
        assignment({ id: 'a3', payeeId: 'dead-3' }),
      ],
      payees: [existing],
    })
  );
  const none = { declined: new Set<string>(), isBookOwned: () => false };

  it('reconnects only the rows whose recipient already has a Payee', () => {
    expect(autoReconnects(groups, none).map((g) => g.payeeId)).toEqual(['dead-1']);
  });

  it('skips a dead Payee the pilot undid a reconnect for', () => {
    expect(autoReconnects(groups, { ...none, declined: new Set(['dead-1']) })).toEqual([]);
  });

  it('never reconnects onto a Payee a Corp Tax Book tracks, since that changes the book’s conflicts', () => {
    expect(autoReconnects(groups, { ...none, isBookOwned: (id) => id === 'p1' })).toEqual([]);
  });
});

describe('ownerOf', () => {
  it('gives a recreated Payee to the character with the most of its rows, lowest id on a tie', () => {
    const rows = (ids: number[]) => ({
      assignments: ids.map((characterId, i) => assignment({ id: `a${i}`, characterId })),
    });
    expect(ownerOf(rows([CHAR_B, CHAR_A, CHAR_B]))).toBe(CHAR_B);
    expect(ownerOf(rows([CHAR_B, CHAR_A]))).toBe(CHAR_A);
  });
});
