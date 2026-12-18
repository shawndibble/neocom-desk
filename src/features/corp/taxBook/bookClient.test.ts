import { beforeEach, describe, expect, it, vi } from 'vitest';

const fns = vi.hoisted(() => ({ callable: vi.fn(), httpsCallable: vi.fn() }));
vi.mock('firebase/functions', () => ({ httpsCallable: fns.httpsCallable }));
vi.mock('@/sync/firebaseApp', () => ({
  getSyncFirestore: vi.fn(),
  getSyncFunctions: () => 'functions',
}));
vi.mock('@/sync/syncAuth', () => ({ ensureSignedIn: vi.fn().mockResolvedValue(undefined) }));
const token = vi.hoisted(() => vi.fn());
vi.mock('@/auth/session', () => ({ getValidAccessToken: token }));

import { bookFeederFrom, editBook, reclaimBook } from './bookClient';

beforeEach(() => {
  vi.clearAllMocks();
  token.mockResolvedValue('access-token');
  fns.httpsCallable.mockReturnValue(fns.callable);
  fns.callable.mockResolvedValue({ data: { officersRevoked: 3 } });
});

describe('reclaimBook', () => {
  it('sends only the access token to reclaimCorpTaxBookCallable and returns officersRevoked', async () => {
    expect(await reclaimBook(7, 98000001)).toEqual({ officersRevoked: 3 });
    expect(token).toHaveBeenCalledWith(7);
    expect(fns.httpsCallable).toHaveBeenCalledWith('functions', 'corpTaxBookCall');
    expect(fns.callable).toHaveBeenCalledWith({
      action: 'reclaimCorpTaxBookCallable',
      data: { corporationId: 98000001, accessToken: 'access-token' },
    });
  });
});

describe('editBook', () => {
  it.each(['reassignPayment', 'markNotTax', 'writeOff'])(
    'sends the access token with %s, which the server re-checks live',
    async (action) => {
      fns.callable.mockResolvedValue({ data: {} });
      await editBook(7, 98000001, { action });
      expect(fns.callable.mock.calls[0]?.[0].data).toMatchObject({ accessToken: 'access-token' });
    }
  );

  it('sends no token with an edit the role cache covers', async () => {
    fns.callable.mockResolvedValue({ data: {} });
    await editBook(7, 98000001, { action: 'assignPayment' });
    expect(token).not.toHaveBeenCalled();
  });

  it('sends a token when a close forfeits, but not when it refunds', async () => {
    fns.callable.mockResolvedValue({ data: {} });
    await editBook(7, 98000001, { action: 'closeAccount', credit: { kind: 'refund' } });
    expect(token).not.toHaveBeenCalled();
    await editBook(7, 98000001, {
      action: 'closeAccount',
      credit: { kind: 'forfeit', basis: { kind: 'consent', note: 'agreed' } },
    });
    expect(token).toHaveBeenCalledWith(7);
    expect(fns.callable.mock.calls[1]?.[0].data).toMatchObject({ accessToken: 'access-token' });
  });

  it('sends no token with a close that names no credit', async () => {
    fns.callable.mockResolvedValue({ data: {} });
    await editBook(7, 98000001, { action: 'closeAccount' });
    expect(token).not.toHaveBeenCalled();
  });

  it('sends a token with any edit when asked for a fresh one', async () => {
    fns.callable.mockResolvedValue({ data: {} });
    await editBook(7, 98000001, { action: 'assignPayment' }, { freshToken: true });
    expect(token).toHaveBeenCalledWith(7);
  });
});

describe('bookFeederFrom', () => {
  const record = {
    corporationId: 5,
    status: 'active' as const,
    mode: 'settled-otherwise' as const,
    invitedBy: 3,
    joinedAt: 1,
    agreedRatePct: 6,
    coveragePeriods: [{ from: '2026-10-01' }],
  };
  const payout = {
    id: 'p1',
    date: '2026-10-05',
    amount: 100,
    method: 'donation' as const,
    status: 'recorded' as const,
    notAPayout: false,
  };

  it('keeps the whole record, turns the last good read into an ISO string and carries payouts', () => {
    expect(bookFeederFrom({ ...record, lastReadWellAt: Date.UTC(2026, 9, 5) }, [payout])).toEqual({
      ...record,
      lastReadWellAt: '2026-10-05T00:00:00.000Z',
      payouts: [payout],
    });
  });

  it('leaves the clock absent when no read has landed', () => {
    expect(bookFeederFrom(record, [])).not.toHaveProperty('lastReadWellAt');
  });
});
