import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { SurveyConnection } from '@/engine/miningTax/surveyConnection';
import { createPayee } from './payees';
import {
  applySurveyConnections,
  refreshSurveyConnection,
  removeSurveyConnection,
  restoreSurveyConnections,
  startSurveyConnection,
  surveyMoonOreTypeIds,
  useSurveyConnections,
} from './surveyConnections';
import { tagAsMoonOre } from './typeOverrides';

const syncMock = vi.hoisted(() => ({ scheduleSync: vi.fn(), setSyncedSetting: vi.fn() }));
vi.mock('@/sync', () => syncMock);

const pricingMock = vi.hoisted(() => ({ loadUnitPricesOnDate: vi.fn() }));
vi.mock('./pricing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./pricing')>()),
  loadUnitPricesOnDate: pricingMock.loadUnitPricesOnDate,
}));

vi.mock('@/sde/loadSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadSde')>()),
  loadMoonOreTypeIds: () => Promise.resolve([45492]),
  loadTypes: () =>
    Promise.resolve({
      45492: { name: 'Bitumens' },
      90001: { name: 'Unpublished Goo' },
      1230: { name: 'Veldspar' },
    }),
}));

const CHAR = 1;
const SYSTEM = 30000142;
const ORE = 45492;
const NOW = Date.UTC(2026, 9, 21, 12);

function connection(overrides: Partial<SurveyConnection> = {}): SurveyConnection {
  return {
    surveyId: 's1',
    characterId: CHAR,
    payeeId: 'p1',
    payeeName: 'Moon Corp',
    taxPct: 10,
    systemId: SYSTEM,
    typeIds: [ORE],
    fromDate: '2026-10-21',
    untilMs: NOW + 60 * 60 * 1000,
    expiresAt: NOW + 7 * 24 * 60 * 60 * 1000,
    connectedAt: NOW,
    ...overrides,
  };
}

const ledger = (quantity: number) => ({
  characterId: CHAR,
  entries: [
    {
      characterId: CHAR,
      date: '2026-10-21',
      solarSystemId: SYSTEM,
      oreLines: [{ typeId: ORE, quantity }],
    },
  ],
});

beforeEach(async () => {
  await Promise.all([
    db.payees.clear(),
    db.miningTaxAssignments.clear(),
    db.miningTaxPaymentLinks.clear(),
    db.settings.clear(),
  ]);
  useSurveyConnections.setState({ value: [], hydrated: false });
  pricingMock.loadUnitPricesOnDate.mockResolvedValue({
    prices: new Map([[ORE, 100]]),
    unpriced: new Set(),
    sellFallback: new Set(),
  });
});

describe('applySurveyConnections across Characters', () => {
  const altLedger = {
    characterId: 2,
    entries: ledger(500).entries.map((e) => ({ ...e, characterId: 2 })),
  };

  async function mainPayee() {
    return createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 10, entityId: 99 });
  }

  it("assigns an alt's ore to the Payee the connecting Character picked", async () => {
    const payee = await mainPayee();
    await restoreSurveyConnections([connection({ payeeId: payee.id })], null);

    const created = await applySurveyConnections([ledger(1000), altLedger], NOW);

    expect(created.map((a) => [a.characterId, a.payeeId, a.taxPct])).toEqual([
      [CHAR, payee.id, 10],
      [2, payee.id, 10],
    ]);
  });

  it("prefers the alt's own record of that Payee", async () => {
    const payee = await mainPayee();
    const own = await createPayee(2, { name: 'Moon Corp', defaultTaxPct: 5, entityId: 99 });
    await restoreSurveyConnections([connection({ payeeId: payee.id })], null);

    const created = await applySurveyConnections([altLedger], NOW);

    expect(created.map((a) => [a.payeeId, a.taxPct])).toEqual([[own.id, 10]]);
  });
});

describe('applySurveyConnections payee for an alt with no record', () => {
  it("uses the connecting Character's record, not a third Character's", async () => {
    const mine = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 10, entityId: 99 });
    const third = await createPayee(3, { name: 'Moon Corp', defaultTaxPct: 10, entityId: 99 });
    await db.payees.delete(third.id);
    await db.payees.put({ ...third, id: '0-sorts-first' });
    await restoreSurveyConnections([connection({ payeeId: mine.id })], null);
    const altEntries = ledger(500).entries.map((e) => ({ ...e, characterId: 2 }));

    const created = await applySurveyConnections([{ characterId: 2, entries: altEntries }], NOW);

    expect(created.map((a) => a.payeeId)).toEqual([mine.id]);
  });
});

describe('startSurveyConnection', () => {
  it('stops every other connection, on any Character, and resolves to what it replaced', async () => {
    const mine = connection({ surveyId: 'a', untilMs: Date.now() + 3_600_000 });
    const alt = connection({ surveyId: 'b', characterId: 2, untilMs: Date.now() + 3_600_000 });
    await restoreSurveyConnections([mine, alt], null);
    const next = connection({ surveyId: 'c' });

    expect(await startSurveyConnection(next)).toEqual([mine, alt]);
    expect(useSurveyConnections.getState().value).toEqual([next]);

    await restoreSurveyConnections([mine, alt], next);
    expect(useSurveyConnections.getState().value).toEqual([mine, alt]);
  });

  it('Undo leaves alone a connection started since', async () => {
    const first = connection({ surveyId: 'a', untilMs: Date.now() + 3_600_000 });
    const replaced = await startSurveyConnection(first);
    const later = { ...first, surveyId: 'b', connectedAt: first.connectedAt + 1 };
    await startSurveyConnection(later);
    await restoreSurveyConnections(replaced, first);
    expect(useSurveyConnections.getState().value).toEqual([later]);
  });
});

describe('refreshSurveyConnection', () => {
  it('saves onto a running connection but never brings back a stopped one', async () => {
    const running = connection({ untilMs: Date.now() + 3_600_000 });
    await startSurveyConnection(running);
    const moved = { ...running, untilMs: running.untilMs + 60_000 };
    await refreshSurveyConnection(moved);
    expect(useSurveyConnections.getState().value).toEqual([moved]);

    await startSurveyConnection({ ...running, surveyId: 'other' });
    await refreshSurveyConnection(moved);
    expect(useSurveyConnections.getState().value.map((c) => c.surveyId)).toEqual(['other']);
  });

  it('reads what is stored, so a tab still holding a replaced connection cannot write it back', async () => {
    const running = connection({ untilMs: Date.now() + 3_600_000 });
    await startSurveyConnection({ ...running, surveyId: 'other' });
    useSurveyConnections.setState({ value: [running] });
    await refreshSurveyConnection({ ...running, untilMs: running.untilMs + 60_000 });
    expect(useSurveyConnections.getState().value.map((c) => c.surveyId)).toEqual(['other']);
  });
});

describe('applySurveyConnections', () => {
  it('assigns the moon’s unassigned ore to the connected Payee at the survey’s rate', async () => {
    const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
    await startSurveyConnection(connection({ payeeId: payee.id }));

    const created = await applySurveyConnections([ledger(50)], NOW);

    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      payeeId: payee.id,
      taxPct: 10,
      oreLines: [{ typeId: ORE, quantity: 50 }],
      estimatedValue: 5000,
      taxOwed: 500,
      status: 'outstanding',
    });
    expect(await db.miningTaxAssignments.count()).toBe(1);
  });

  it('assigns nothing twice: a second pass leaves growth to the first Assignment', async () => {
    const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
    await startSurveyConnection(connection({ payeeId: payee.id }));
    await applySurveyConnections([ledger(50)], NOW);

    expect(await applySurveyConnections([ledger(80)], NOW)).toEqual([]);
    expect(await db.miningTaxAssignments.count()).toBe(1);
  });

  it("names the survey's refinery on the corp book's unlabelled Assignment it leaves billing", async () => {
    await db.miningTaxAssignments.put({
      id: 'book',
      characterId: CHAR,
      date: '2026-10-21',
      solarSystemId: SYSTEM,
      payeeId: 'corp',
      oreLines: [{ typeId: ORE, quantity: 50 }],
      taxPct: 5,
      estimatedValue: 5000,
      taxOwed: 250,
      status: 'outstanding',
      updatedAt: 1,
    });
    await startSurveyConnection(connection({ structureLabel: 'Coesite Collector' }));

    expect(await applySurveyConnections([ledger(50)], NOW)).toEqual([]);

    expect(await db.miningTaxAssignments.get('book')).toMatchObject({
      label: 'Coesite Collector',
      payeeId: 'corp',
      taxPct: 5,
    });
  });

  it('skips a connection whose Payee was deleted', async () => {
    await startSurveyConnection(connection({ payeeId: 'gone' }));
    expect(await applySurveyConnections([ledger(50)], NOW)).toEqual([]);
  });

  it('does nothing once the connection is removed', async () => {
    const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
    await startSurveyConnection(connection({ payeeId: payee.id }));
    await removeSurveyConnection('s1', CHAR);
    expect(await applySurveyConnections([ledger(50)], NOW)).toEqual([]);
  });

  describe('over an Assignment a Default System made', () => {
    const OTHER_ORE = 45490;
    const madeByDefault = (oreLines: { typeId: number; quantity: number }[], over = {}) => ({
      id: 'dflt',
      characterId: CHAR,
      date: '2026-10-21',
      solarSystemId: SYSTEM,
      payeeId: 'landlord',
      oreLines,
      taxPct: 7,
      estimatedValue: 5000,
      taxOwed: 350,
      status: 'outstanding' as const,
      override: false,
      updatedAt: 1,
      ...over,
    });

    it('takes the whole of it over: the default’s row goes and the Survey’s Payee holds the ore', async () => {
      const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
      await db.miningTaxAssignments.put(madeByDefault([{ typeId: ORE, quantity: 50 }]));
      await startSurveyConnection(connection({ payeeId: payee.id }));

      const created = await applySurveyConnections([ledger(50)], NOW);

      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({ payeeId: payee.id, taxPct: 10 });
      expect('override' in created[0]).toBe(false);
      expect((await db.miningTaxAssignments.toArray()).map((a) => a.id)).toEqual([created[0].id]);
    });

    it('takes only its own ore types and leaves the rest with the default', async () => {
      const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
      await db.miningTaxAssignments.put(
        madeByDefault([
          { typeId: OTHER_ORE, quantity: 20 },
          { typeId: ORE, quantity: 50 },
        ])
      );
      await startSurveyConnection(connection({ payeeId: payee.id }));
      const mixed = {
        characterId: CHAR,
        entries: [
          {
            characterId: CHAR,
            date: '2026-10-21',
            solarSystemId: SYSTEM,
            oreLines: [
              { typeId: OTHER_ORE, quantity: 20 },
              { typeId: ORE, quantity: 50 },
            ],
          },
        ],
      };

      await applySurveyConnections([mixed], NOW);

      const rows = await db.miningTaxAssignments.toArray();
      const kept = rows.find((a) => a.id === 'dflt');
      expect(kept?.oreLines).toEqual([{ typeId: OTHER_ORE, quantity: 20 }]);
      expect(kept?.override).toBe(false);
      expect(rows.find((a) => a.id !== 'dflt')).toMatchObject({
        payeeId: payee.id,
        oreLines: [{ typeId: ORE, quantity: 50 }],
      });
    });

    it('leaves one the pilot changed, or on or before its Payee’s paid-through, alone', async () => {
      const payee = await createPayee(CHAR, { name: 'Moon Corp', defaultTaxPct: 5 });
      await db.miningTaxAssignments.put(
        madeByDefault([{ typeId: ORE, quantity: 50 }], { override: undefined })
      );
      await startSurveyConnection(connection({ payeeId: payee.id }));
      expect(await applySurveyConnections([ledger(50)], NOW)).toEqual([]);
      expect((await db.miningTaxAssignments.get('dflt'))?.payeeId).toBe('landlord');

      await db.miningTaxAssignments.put(madeByDefault([{ typeId: ORE, quantity: 50 }]));
      await db.miningTaxPaymentLinks.put({
        id: 'journal:1',
        characterId: CHAR,
        payeeId: 'landlord',
        kind: 'journal',
        refId: 1,
        amount: 350,
        paidOn: '2026-10-22',
        source: 'manual',
        updatedAt: 0,
      });
      expect(await applySurveyConnections([ledger(50)], NOW)).toEqual([]);
    });
  });
});

describe('surveyMoonOreTypeIds', () => {
  it('finds the moon ores among the scanned names, ore the pilot tagged as moon ore included', async () => {
    await tagAsMoonOre(90001);
    expect(await surveyMoonOreTypeIds(['Bitumens', 'Veldspar', 'Unpublished Goo'])).toEqual([
      45492, 90001,
    ]);
  });
});
