import { describe, expect, it } from 'vitest';
import type { Contract } from '@/esi/endpoints';
import { summarizeContracts } from './contractsSummary';

const make = (over: Partial<Contract>): Contract => ({
  contract_id: 1,
  issuer_id: 10,
  issuer_corporation_id: 99,
  assignee_id: 20,
  acceptor_id: 0,
  type: 'item_exchange',
  status: 'outstanding',
  for_corporation: false,
  availability: 'personal',
  date_issued: '2026-01-01T00:00:00Z',
  date_expired: '2026-02-01T00:00:00Z',
  ...over,
});

describe('summarizeContracts', () => {
  it('is zero for no rows', () => {
    expect(summarizeContracts([], () => 10)).toEqual({
      outstanding: 0,
      toReceive: 0,
      toPay: 0,
      collateralLocked: 0,
    });
  });

  it('sells receive, buys pay, couriers flip', () => {
    const rows = [
      make({ contract_id: 1, price: 100 }),
      make({ contract_id: 2, issuer_id: 20, price: 40 }),
      make({ contract_id: 3, type: 'courier', reward: 7, collateral: 5 }),
      make({ contract_id: 4, type: 'courier', issuer_id: 20, reward: 3 }),
    ];
    expect(summarizeContracts(rows, () => 10)).toEqual({
      outstanding: 4,
      toReceive: 103,
      toPay: 47,
      collateralLocked: 0,
    });
  });

  it('locks collateral on in-progress couriers only and skips other statuses', () => {
    const rows = [
      make({ type: 'courier', status: 'in_progress', collateral: 500, reward: 9 }),
      make({ status: 'finished', price: 1000 }),
      make({ type: 'item_exchange', status: 'in_progress', collateral: 77 }),
    ];
    const s = summarizeContracts(rows, () => 10);
    expect(s.collateralLocked).toBe(500);
    expect(s.outstanding).toBe(0);
    expect(s.toReceive).toBe(0);
  });

  it('uses the corporation as owner for corp contracts', () => {
    const rows = [make({ for_corporation: true, price: 50 })];
    expect(summarizeContracts(rows, () => 99).toReceive).toBe(50);
    expect(summarizeContracts(rows, () => 10).toPay).toBe(50);
  });

  it('treats a corp-issued contract as issued by the issuing character', () => {
    const rows = [make({ for_corporation: true, price: 50 })];
    expect(summarizeContracts(rows, () => 10).toReceive).toBe(50);
  });

  it('counts outstanding but adds no ISK when the owner is unknown', () => {
    const s = summarizeContracts([make({ price: 5 })], () => null);
    expect(s).toMatchObject({ outstanding: 1, toReceive: 0, toPay: 0 });
  });
});
