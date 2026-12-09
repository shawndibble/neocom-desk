import { describe, expect, it } from 'vitest';
import type {
  ProductionLossRecord,
  ProductionOrderWatchRecord,
  ProductionRunRecord,
  ProductionSaleLinkRecord,
} from '@/db';
import type { WalletTransaction } from '@/esi/endpoints';
import { autoSaleLinks, surplusAutoLinkIds } from './autoSaleLinks';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-01T00:00:00Z');
const TYPE = 587;

function run(id: string, over: Partial<ProductionRunRecord> = {}): ProductionRunRecord {
  return {
    id,
    characterId: 1,
    buildPlanId: 'p',
    productTypeID: TYPE,
    quantity: 10,
    materialCost: 0,
    jobFee: 0,
    totalCost: 0,
    loggedAt: T0,
    updatedAt: T0,
    ...over,
  };
}

function sale(id: number, day: number, quantity: number, over: Partial<WalletTransaction> = {}) {
  return {
    transaction_id: id,
    date: new Date(T0 + day * DAY).toISOString(),
    type_id: TYPE,
    quantity,
    unit_price: 100,
    is_buy: false,
    client_id: 1,
    location_id: 1,
    is_personal: true,
    journal_ref_id: id,
    ...over,
  } as WalletTransaction;
}

function link(
  runId: string,
  quantity: number,
  over: Partial<ProductionSaleLinkRecord> = {}
): ProductionSaleLinkRecord {
  return {
    id: `l:${runId}:${quantity}:${over.transactionId ?? 'm'}`,
    characterId: 1,
    runId,
    quantity,
    unitPrice: 1,
    linkedAt: T0,
    updatedAt: T0,
    ...over,
  };
}

function match(input: {
  runs: ProductionRunRecord[];
  transactions: WalletTransaction[];
  saleLinks?: ProductionSaleLinkRecord[];
  orderWatches?: ProductionOrderWatchRecord[];
  losses?: ProductionLossRecord[];
}) {
  return autoSaleLinks({
    saleLinks: [],
    orderWatches: [],
    losses: [],
    ...input,
  });
}

describe('autoSaleLinks', () => {
  it('links a sale after the run was logged, at the sale price', () => {
    const result = match({
      runs: [run('a')],
      transactions: [sale(1, 1, 4, { unit_price: 250 })],
    });

    expect(result).toEqual([{ runId: 'a', transactionId: 1, quantity: 4, unitPrice: 250 }]);
  });

  it('never links a sale made before the run was logged', () => {
    expect(
      match({ runs: [run('a', { loggedAt: T0 + 2 * DAY })], transactions: [sale(1, 1, 4)] })
    ).toEqual([]);
  });

  it('ignores buys and other item types', () => {
    const result = match({
      runs: [run('a')],
      transactions: [sale(1, 1, 4, { is_buy: true }), sale(2, 1, 4, { type_id: 34 })],
    });

    expect(result).toEqual([]);
  });

  it('fills the oldest run first, then the next', () => {
    const result = match({
      runs: [run('new', { loggedAt: T0 + DAY }), run('old', { quantity: 6, loggedAt: T0 })],
      transactions: [sale(1, 2, 10)],
    });

    expect(result).toEqual([
      { runId: 'old', transactionId: 1, quantity: 6, unitPrice: 100 },
      { runId: 'new', transactionId: 1, quantity: 4, unitPrice: 100 },
    ]);
  });

  it('works through sales oldest first', () => {
    const result = match({
      runs: [run('a', { quantity: 5 })],
      transactions: [sale(2, 3, 5), sale(1, 1, 5)],
    });

    expect(result).toEqual([{ runId: 'a', transactionId: 1, quantity: 5, unitPrice: 100 }]);
  });

  it('leaves unmatched units alone once every run is full', () => {
    const result = match({ runs: [run('a', { quantity: 3 })], transactions: [sale(1, 1, 10)] });

    expect(result).toEqual([{ runId: 'a', transactionId: 1, quantity: 3, unitPrice: 100 }]);
  });

  it('counts units already sold or lost against a run', () => {
    const result = match({
      runs: [run('a', { quantity: 10 })],
      transactions: [sale(1, 1, 10)],
      saleLinks: [link('a', 4)],
      losses: [
        {
          id: 'x',
          characterId: 1,
          runId: 'a',
          quantity: 3,
          lostAt: T0,
          createdAt: T0,
          insurancePayout: 0,
          updatedAt: T0,
        },
      ],
    });

    expect(result).toEqual([{ runId: 'a', transactionId: 1, quantity: 3, unitPrice: 100 }]);
  });

  it('leaves a run with a watched order to the watch, since its fills also hit the wallet', () => {
    const result = match({
      runs: [run('a'), run('b', { loggedAt: T0 + DAY })],
      transactions: [sale(1, 2, 4)],
      orderWatches: [
        {
          id: 'w',
          characterId: 1,
          runId: 'a',
          orderId: 9,
          unitPrice: 1,
          initialVolumeRemain: 10,
          lastKnownVolumeRemain: 8,
          closed: false,
          watchedAt: T0,
          updatedAt: T0,
        },
      ],
    });

    expect(result).toEqual([{ runId: 'b', transactionId: 1, quantity: 4, unitPrice: 100 }]);
  });

  it('never re-links a sale that is already linked, and only fills what is left of a split one', () => {
    const result = match({
      runs: [run('a', { quantity: 20 })],
      transactions: [sale(1, 1, 10), sale(2, 1, 10)],
      saleLinks: [link('a', 10, { transactionId: 1 }), link('a', 4, { transactionId: 2 })],
    });

    expect(result).toEqual([{ runId: 'a', transactionId: 2, quantity: 6, unitPrice: 100 }]);
  });

  it('never auto-links a sale the user ignored, to any run', () => {
    const result = match({
      runs: [run('a'), run('b', { loggedAt: T0 + DAY })],
      transactions: [sale(1, 2, 4), sale(2, 2, 4)],
      saleLinks: [link('', 4, { transactionId: 1, ignored: true })],
    });

    expect(result).toEqual([{ runId: 'a', transactionId: 2, quantity: 4, unitPrice: 100 }]);
  });

  it('is idempotent: running again over its own links adds nothing', () => {
    const first = match({ runs: [run('a')], transactions: [sale(1, 1, 4)] });
    const links = first.map((l) => link(l.runId, l.quantity, { transactionId: l.transactionId }));

    expect(match({ runs: [run('a')], transactions: [sale(1, 1, 4)], saleLinks: links })).toEqual(
      []
    );
  });
});

describe('surplusAutoLinkIds', () => {
  const runs = [run('old'), run('new', { loggedAt: T0 + DAY })];

  it('drops the newest-run auto link when two devices linked the same sale twice', () => {
    const links = [
      link('old', 4, { id: 'auto:old', transactionId: 1, auto: true }),
      link('new', 4, { id: 'auto:new', transactionId: 1, auto: true }),
    ];

    expect(surplusAutoLinkIds({ runs, transactions: [sale(1, 2, 4)], saleLinks: links })).toEqual([
      'auto:new',
    ]);
  });

  it('keeps a sale split across runs whose parts add up', () => {
    const links = [
      link('old', 3, { id: 'a', transactionId: 1, auto: true }),
      link('new', 1, { id: 'b', transactionId: 1, auto: true }),
    ];

    expect(surplusAutoLinkIds({ runs, transactions: [sale(1, 2, 4)], saleLinks: links })).toEqual(
      []
    );
  });

  it('never drops a link the pilot made by hand', () => {
    const links = [
      link('old', 4, { id: 'manual', transactionId: 1 }),
      link('new', 4, { id: 'auto:new', transactionId: 1, auto: true }),
    ];

    expect(surplusAutoLinkIds({ runs, transactions: [sale(1, 2, 4)], saleLinks: links })).toEqual([
      'auto:new',
    ]);
  });
});
