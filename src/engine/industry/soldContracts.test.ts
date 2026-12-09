import { describe, expect, it } from 'vitest';
import type { Contract, ContractBid, ContractItem } from '@/esi/endpoints';
import { couldBeSoldContract, soldContractOffers } from './soldContracts';

const ME = 90000001;
const TYPE = 34;

function contract(over: Partial<Contract> = {}): Contract {
  return {
    contract_id: 1,
    issuer_id: ME,
    issuer_corporation_id: 5,
    assignee_id: 0,
    acceptor_id: 777,
    type: 'item_exchange',
    status: 'finished',
    for_corporation: false,
    availability: 'public',
    date_issued: '2026-12-01T10:00:00Z',
    date_expired: '2026-12-15T10:00:00Z',
    date_completed: '2026-12-02T10:00:00Z',
    price: 1_000_000,
    ...over,
  };
}

function item(over: Partial<ContractItem> = {}): ContractItem {
  return {
    record_id: 1,
    type_id: TYPE,
    quantity: 10,
    is_included: true,
    is_singleton: false,
    ...over,
  };
}

function offers(
  contracts: Contract[],
  items: Record<number, ContractItem[]>,
  bids: Record<number, ContractBid[]> = {},
  linked: number[] = []
) {
  return soldContractOffers({
    contracts,
    itemsByContract: new Map(Object.entries(items).map(([k, v]) => [Number(k), v])),
    bidsByContract: new Map(Object.entries(bids).map(([k, v]) => [Number(k), v])),
    characterId: ME,
    typeId: TYPE,
    linkedContractIds: new Set(linked),
  });
}

describe('couldBeSoldContract', () => {
  it('accepts a finished contract the character issued', () => {
    expect(couldBeSoldContract(contract(), ME)).toBe(true);
  });

  it.each([
    ['one the character bought', contract({ issuer_id: 123 })],
    ['a corporation contract', contract({ for_corporation: true })],
    ['an outstanding contract', contract({ status: 'outstanding' })],
    ['a cancelled contract', contract({ status: 'cancelled' })],
    ['a courier contract', contract({ type: 'courier' })],
    ['a loan contract', contract({ type: 'loan' })],
  ])('rejects %s', (_, c) => {
    expect(couldBeSoldContract(c, ME)).toBe(false);
  });
});

describe('soldContractOffers', () => {
  it('turns an item exchange of one item type into a sale priced per unit', () => {
    const result = offers([contract({ price: 1_000_000 })], { 1: [item({ quantity: 10 })] });

    expect(result).toEqual([
      { contractId: 1, quantity: 10, unitPrice: 100_000, soldAt: '2026-12-02T10:00:00Z' },
    ]);
  });

  it('sums several lines of the same item', () => {
    const result = offers([contract({ price: 900 })], {
      1: [item({ record_id: 1, quantity: 4 }), item({ record_id: 2, quantity: 5 })],
    });

    expect(result[0]).toMatchObject({ quantity: 9, unitPrice: 100 });
  });

  it('skips a contract holding any other item', () => {
    const result = offers([contract()], { 1: [item(), item({ record_id: 2, type_id: 35 })] });

    expect(result).toEqual([]);
  });

  it('skips a contract that also asks for items in return', () => {
    const result = offers([contract()], {
      1: [item(), item({ record_id: 2, is_included: false })],
    });

    expect(result).toEqual([]);
  });

  it('skips a contract of a different item', () => {
    expect(offers([contract()], { 1: [item({ type_id: 35 })] })).toEqual([]);
  });

  it('skips a free contract', () => {
    expect(offers([contract({ price: 0 })], { 1: [item()] })).toEqual([]);
  });

  it('skips contracts already linked to a run', () => {
    expect(offers([contract()], { 1: [item()] }, {}, [1])).toEqual([]);
  });

  it('skips a contract whose items were never read', () => {
    expect(offers([contract()], {})).toEqual([]);
  });

  it('prices a finished auction at its highest bid', () => {
    const result = offers(
      [contract({ type: 'auction', price: 1, buyout: 9_000_000 })],
      { 1: [item({ quantity: 10 })] },
      {
        1: [
          { bid_id: 1, amount: 2_000_000, date_bid: '2026-12-01T11:00:00Z', bidder_id: 5 },
          { bid_id: 2, amount: 4_000_000, date_bid: '2026-12-01T12:00:00Z', bidder_id: 6 },
        ],
      }
    );

    expect(result).toEqual([
      { contractId: 1, quantity: 10, unitPrice: 400_000, soldAt: '2026-12-02T10:00:00Z' },
    ]);
  });

  it('skips a finished auction with no bid on record', () => {
    expect(offers([contract({ type: 'auction' })], { 1: [item()] }, { 1: [] })).toEqual([]);
    expect(offers([contract({ type: 'auction' })], { 1: [item()] })).toEqual([]);
  });

  it('lists the newest sale first', () => {
    const result = offers(
      [
        contract({ contract_id: 1, date_completed: '2026-12-02T10:00:00Z' }),
        contract({ contract_id: 2, date_completed: '2026-12-05T10:00:00Z' }),
      ],
      { 1: [item()], 2: [item()] }
    );

    expect(result.map((o) => o.contractId)).toEqual([2, 1]);
  });

  it('falls back to the issue date when a contract has no completion date', () => {
    const result = offers([contract({ date_completed: undefined })], { 1: [item()] });

    expect(result[0].soldAt).toBe('2026-12-01T10:00:00Z');
  });
});
