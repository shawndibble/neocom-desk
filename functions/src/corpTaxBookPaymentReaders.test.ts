import { describe, expect, it } from 'vitest';
import { paymentReaderFixes, paymentReaders } from './corpTaxBookPaymentReaders.js';

const miners = [
  { id: 'g1', characterIds: [10, 11, 12], officerClaimed: [12], aliases: ['old1'] },
  { id: 'g2', characterIds: [20, 21], pendingConfirmation: [21] },
];

describe('paymentReaders: who reads a payment is who reads the Miner it pays', () => {
  it('names the Miner’s confirmed Characters, never a claimed or pending one', () => {
    expect(paymentReaders('g1', miners)).toEqual(['char:10', 'char:11']);
    expect(paymentReaders('g2', miners)).toEqual(['char:20']);
  });

  it('reads a solo or absorbed id through the current grouping', () => {
    expect(paymentReaders('solo:11', miners)).toEqual(['char:10', 'char:11']);
    expect(paymentReaders('old1', miners)).toEqual(['char:10', 'char:11']);
    expect(paymentReaders('solo:99', miners)).toEqual(['char:99']);
  });

  it('is no one for a payment no Miner holds', () => {
    expect(paymentReaders(undefined, miners)).toEqual([]);
  });
});

describe('paymentReaderFixes: the payments whose readers drifted from their Miner', () => {
  it('gives a placed payment with no readers its Miner’s, and fixes stale ones', () => {
    expect(
      paymentReaderFixes(
        [
          { id: 'p1', minerId: 'g1' },
          { id: 'p2', minerId: 'g2', uids: ['char:20', 'char:21'] },
          { id: 'p3', minerId: 'g1', uids: ['char:11', 'char:10'] },
        ],
        miners
      )
    ).toEqual([
      { id: 'p1', uids: ['char:10', 'char:11'] },
      { id: 'p2', uids: ['char:20'] },
    ]);
  });

  it('empties the readers of a payment taken off its Miner, and leaves an unread one alone', () => {
    expect(
      paymentReaderFixes(
        [{ id: 'p1', uids: ['char:10'] }, { id: 'p2' }, { id: 'p3', uids: [] }],
        miners
      )
    ).toEqual([{ id: 'p1', uids: [] }]);
  });
});
