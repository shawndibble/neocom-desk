import { beforeEach, describe, expect, it, vi } from 'vitest';

const wallet = vi.hoisted(() => ({
  hasWalletScope: vi.fn(),
  loadWalletJournalHistory: vi.fn(),
}));
vi.mock('@/features/character/wallet', () => wallet);

import { loadRattingWidget } from './rattingLoader';

beforeEach(() => {
  vi.clearAllMocks();
  wallet.hasWalletScope.mockResolvedValue(true);
});

describe('loadRattingWidget', () => {
  it('asks for the wallet scope when the pilot has not granted it', async () => {
    wallet.hasWalletScope.mockResolvedValue(false);
    const data = await loadRattingWidget(1);
    expect(data.needsReauth).toBe(true);
    expect(wallet.loadWalletJournalHistory).not.toHaveBeenCalled();
  });

  it('asks to sign in again when the read needs reauth and nothing is cached', async () => {
    wallet.loadWalletJournalHistory.mockResolvedValue({ cached: null, needsReauth: true });
    const data = await loadRattingWidget(1);
    expect(data.needsReauth).toBe(true);
    expect(data.journals).toEqual([]);
  });

  it('fails, not empty, when the read fails with nothing cached', async () => {
    wallet.loadWalletJournalHistory.mockResolvedValue({ cached: null, needsReauth: false });
    await expect(loadRattingWidget(1)).rejects.toThrow();
  });
});
