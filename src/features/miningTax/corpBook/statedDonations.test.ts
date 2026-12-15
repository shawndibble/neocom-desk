import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { statedDonationsOf } from './corpBookView';
import { corpPayeeId } from './corpRows';

const link = (over: Partial<PayeePaymentLink> = {}): PayeePaymentLink => ({
  payeeId: corpPayeeId(5),
  kind: 'recorded',
  refId: 'r1',
  amount: 1_000_000,
  paidOn: '2026-11-20',
  source: 'manual',
  characterId: 7,
  ...over,
});

describe('statedDonationsOf', () => {
  it("reads a payment recorded to the book's Payee as a donation sent that day", () => {
    expect(statedDonationsOf([link()], 5)).toEqual([
      {
        characterId: 7,
        counterpartyId: 5,
        amount: 1_000_000,
        date: new Date(2026, 10, 20, 23, 59, 59).toISOString(),
        method: 'donation',
        stated: true,
      },
    ]);
  });

  it('never dates a payment after the moment it was recorded', () => {
    const recordedAt = new Date(2026, 10, 20, 22, 21);
    expect(statedDonationsOf([link({ updatedAt: recordedAt.getTime() })], 5)[0]?.date).toBe(
      recordedAt.toISOString()
    );
  });

  it('keeps a back-dated payment on its own local day', () => {
    const recordedAt = new Date(2026, 10, 23, 9, 0).getTime();
    expect(statedDonationsOf([link({ updatedAt: recordedAt })], 5)[0]?.date).toBe(
      new Date(2026, 10, 20, 23, 59, 59).toISOString()
    );
  });

  it('reads the paid day in local time', () => {
    vi.stubEnv('TZ', 'America/Chicago');
    onTestFinished(() => void vi.unstubAllEnvs());
    expect(statedDonationsOf([link()], 5)[0]?.date).toBe('2026-11-21T05:59:59.000Z');
  });

  it("ignores another corporation's, a wallet link, and one with no paying Character", () => {
    expect(
      statedDonationsOf(
        [
          link({ payeeId: corpPayeeId(6) }),
          link({ kind: 'journal', refId: 9 }),
          link({ characterId: undefined }),
        ],
        5
      )
    ).toEqual([]);
  });
});
