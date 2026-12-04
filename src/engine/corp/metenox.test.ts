import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import {
  METENOX_GAS_PER_HOUR,
  MAGMATIC_GAS_TYPE_ID,
  gasBays,
  gasExpiresMs,
  gasPlan,
} from './metenox';

const READ = Date.UTC(2026, 11, 1);

function asset(over: Partial<Parameters<typeof gasBays>[0][number]> = {}) {
  return {
    type_id: MAGMATIC_GAS_TYPE_ID,
    quantity: 400,
    location_id: 1001,
    location_flag: 'StructureFuel',
    ...over,
  };
}

describe('gasBays', () => {
  it('sums magmatic gas in each fuel bay and ignores other items and flags', () => {
    const bays = gasBays([
      asset(),
      asset({ quantity: 100 }),
      asset({ type_id: 4051, quantity: 999 }),
      asset({ location_flag: 'CorpSAG1', quantity: 999 }),
      asset({ location_id: 1002, quantity: 7 }),
    ]);
    expect(bays.get(1001)).toBe(500);
    expect(bays.get(1002)).toBe(7);
  });
});

describe('gasExpiresMs', () => {
  it('turns gas on hand into a runway at the burn rate', () => {
    expect(gasExpiresMs(METENOX_GAS_PER_HOUR * 10, READ)).toBe(READ + 10 * HOUR_MS);
  });

  it('is unknown when the bay was not read', () => {
    expect(gasExpiresMs(null, READ)).toBeNull();
    expect(gasExpiresMs(100, null)).toBeNull();
  });

  it('is the read time when the bay is empty', () => {
    expect(gasExpiresMs(0, READ)).toBe(READ);
  });
});

describe('gasPlan', () => {
  it('needs the gas for the hours between runway end and the until date', () => {
    const untilMs = READ + 20 * HOUR_MS;
    expect(gasPlan({ gas: METENOX_GAS_PER_HOUR * 10, readAtMs: READ, untilMs }).needed).toBe(
      METENOX_GAS_PER_HOUR * 10
    );
  });

  it('needs nothing when the runway already covers the date', () => {
    expect(
      gasPlan({ gas: METENOX_GAS_PER_HOUR * 30, readAtMs: READ, untilMs: READ + 20 * HOUR_MS })
        .needed
    ).toBe(0);
  });

  it('is unknown, never zero, when the bay was not read', () => {
    expect(gasPlan({ gas: null, readAtMs: null, untilMs: READ + HOUR_MS }).needed).toBeNull();
  });
});
