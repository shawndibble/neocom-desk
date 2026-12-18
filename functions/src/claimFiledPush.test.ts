import { describe, expect, it, vi } from 'vitest';
import { notifyClaimFiled, type ClaimPushDeps } from './claimFiledPush.js';

const deps = (over: Partial<ClaimPushDeps> = {}): ClaimPushDeps => ({
  db: {} as ClaimPushDeps['db'],
  now: () => 1000,
  push: { send: async () => 'sent' },
  log: vi.fn(),
  notifyBudgetMs: 5,
  ...over,
});

describe('notifyClaimFiled', () => {
  it('logs and returns when the recipients cannot be read', async () => {
    const d = deps();
    await notifyClaimFiled(
      d,
      async () => {
        throw new Error('firestore down');
      },
      { corporationId: 1 }
    );
    expect(d.log).toHaveBeenCalledWith('claimFiled push failed', {
      corporationId: 1,
      error: 'Error',
    });
  });

  it('stops waiting once the budget runs out and logs it', async () => {
    const d = deps();
    await notifyClaimFiled(d, () => new Promise(() => {}), { opId: 'op-1' });
    expect(d.log).toHaveBeenCalledWith('claimFiled push timed out', { opId: 'op-1' });
  });

  it('does nothing without a push sender', async () => {
    const firesOf = vi.fn(async () => []);
    await notifyClaimFiled(deps({ push: undefined }), firesOf, {});
    expect(firesOf).not.toHaveBeenCalled();
  });
});
