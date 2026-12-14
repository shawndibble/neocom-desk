import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { opFixture } from '@/engine/fleets/testOps';
import type { FleetOpPayout } from '@/engine/fleets/types';
import { seedCharacter } from '@/test/seed';
import { LocalPayoutWalletSync } from './LocalPayoutWalletSync';

const wallet = vi.hoisted(() => ({
  hasWalletScope: vi.fn(),
  loadWalletJournalHistory: vi.fn(),
}));
vi.mock('@/features/character/wallet', () => wallet);

const payout: FleetOpPayout = {
  id: 'p-sync',
  name: 'Loot',
  communityId: null,
  createdAt: Date.parse('2026-01-01T00:00:00Z'),
  totalIsk: 200,
  shares: [
    { characterId: 2, pilotName: 'Sent Pilot', isk: 100, paid: false },
    { characterId: 3, pilotName: 'Waiting Pilot', isk: 100, paid: false },
  ],
};

describe('LocalPayoutWalletSync', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
    wallet.hasWalletScope.mockResolvedValue(true);
    wallet.loadWalletJournalHistory.mockResolvedValue({
      cached: {
        data: [
          {
            id: 55,
            date: '2026-01-02T00:00:00Z',
            ref_type: 'player_donation',
            amount: -100,
            second_party_id: 2,
          },
        ],
      },
    });
  });

  it('marks a share the wallet shows as sent, without the payout being opened', async () => {
    const op = opFixture({ characterId: 1, payouts: [payout] });
    await db.fleetOps.put(op);
    render(<LocalPayoutWalletSync op={op} ops={[op]} payout={payout} />);
    await waitFor(async () => {
      const stored = await db.fleetOps.get(op.id);
      expect(stored!.payouts![0]!.shares.map((share) => share.paid)).toEqual([true, false]);
    });
  });
});
