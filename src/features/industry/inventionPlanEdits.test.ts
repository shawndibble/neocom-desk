import { describe, expect, it } from 'vitest';
import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import {
  comparableInventionAsks,
  splitAttemptsRecord,
  withInventionSettings,
} from './inventionPlanEdits';

describe('withInventionSettings', () => {
  it('merges a change and drops keys set to undefined', () => {
    const next = withInventionSettings(
      { copyFirst: true, copiesWanted: 1, decryptorTypeID: 34201, attempts: { 1: 3 } },
      { decryptorTypeID: undefined, copiesWanted: 2 }
    );
    expect(next).toEqual({ copyFirst: true, copiesWanted: 2, attempts: { 1: 3 } });
    expect('decryptorTypeID' in next).toBe(false);
  });

  it('keeps an explicit null (no decryptor)', () => {
    expect(
      withInventionSettings({ copyFirst: false, copiesWanted: 1 }, { decryptorTypeID: null })
    ).toEqual({ copyFirst: false, copiesWanted: 1, decryptorTypeID: null });
  });
});

describe('splitAttemptsRecord', () => {
  it('writes every shown inventor, keyed by character', () => {
    expect(
      splitAttemptsRecord(4, [
        { characterId: 7, chance: 0.3, freeSlots: 5 },
        { characterId: 9, chance: 0.4, freeSlots: 2 },
      ])
    ).toEqual({ 7: 2, 9: 2 });
  });
});

const row = (patch: Partial<BpcContractRow>): BpcContractRow => ({
  contractId: 1,
  regionId: 10000002,
  locationId: 60003760,
  typeId: 500,
  price: 30e6,
  isAuction: false,
  me: 2,
  te: 4,
  runs: 10,
  quantity: 1,
  dateExpired: 0,
  isMultiType: false,
  ...patch,
});

describe('comparableInventionAsks', () => {
  it('keeps single-item copy contracts of this blueprint, priced per copy', () => {
    const asks = comparableInventionAsks(
      [
        row({ contractId: 1 }),
        row({ contractId: 2, typeId: 501 }),
        row({ contractId: 3, isMultiType: true }),
        row({ contractId: 4, runs: -1 }),
        row({ contractId: 5, price: 0 }),
        row({ contractId: 6, quantity: 2, price: 60e6 }),
        row({ contractId: 7, isAuction: true, buyout: undefined }),
      ],
      500,
      { me: 4, runs: 8 }
    );
    expect(asks.map((a) => a.contractId)).toEqual([1, 6]);
    expect(asks[1]!.price).toBe(30e6);
  });

  it('lists copies comparable to the tier first, then by price per run', () => {
    const asks = comparableInventionAsks(
      [
        row({ contractId: 1, me: 2, runs: 10, price: 20e6 }),
        row({ contractId: 2, me: 4, runs: 8, price: 33e6 }),
        row({ contractId: 3, me: 4, runs: 8, price: 31.5e6 }),
        row({ contractId: 4, me: 3, runs: 4, price: 4e6 }),
        row({ contractId: 5, me: 4, runs: 12, price: 36e6 }),
        row({ contractId: 6, me: 4, runs: 1, price: 0.5e6 }),
      ],
      500,
      { me: 4, runs: 8 }
    );
    expect(asks.map((a) => a.contractId)).toEqual([5, 3, 2, 6, 4, 1]);
  });
});
