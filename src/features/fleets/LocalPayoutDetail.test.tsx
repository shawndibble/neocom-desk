import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { db } from '@/db';
import { opFixture } from '@/engine/fleets/testOps';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import { seedCharacter } from '@/test/seed';
import { useFleetOps } from './fleetStore';
import { LocalPayoutDetail } from './LocalPayoutDetail';

const wallet = vi.hoisted(() => ({
  hasWalletScope: vi.fn(),
  loadWalletJournalHistory: vi.fn(),
}));
vi.mock('@/features/character/wallet', () => wallet);

const payout: FleetOpPayout = {
  id: 'p1',
  name: 'Loot',
  communityId: null,
  createdAt: Date.parse('2026-01-01T00:00:00Z'),
  totalIsk: 200,
  shares: [
    { characterId: 2, pilotName: 'Sent Pilot', isk: 100, paid: false },
    { characterId: 3, pilotName: 'Waiting Pilot', isk: 100, paid: false },
  ],
};

function Detail() {
  const ops: FleetOp[] = useFleetOps() ?? [];
  const op = ops[0];
  return op ? (
    <LocalPayoutDetail op={op} ops={ops} payout={op.payouts![0]!} onClose={() => undefined} />
  ) : null;
}

const paid = (name: string) => screen.getByRole('checkbox', { name: `Paid: ${name}` });

describe('LocalPayoutDetail', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
    await db.fleetOps.put(opFixture({ characterId: 1, payouts: [payout] }));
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

  it('ticks a share the wallet shows as sent, and marks the rest on request', async () => {
    render(
      <MemoryRouter>
        <Detail />
      </MemoryRouter>
    );
    expect(await screen.findByRole('link', { name: /^Sent in game/ })).toHaveAttribute(
      'href',
      '/wallet/journal?highlight=55'
    );
    await waitFor(() => expect(paid('Sent Pilot')).toBeChecked());
    expect(paid('Waiting Pilot')).not.toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Mark all paid' }));
    const confirm = await screen.findByRole('dialog', { name: 'Mark every share paid?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Mark all paid' }));
    await waitFor(() => expect(paid('Waiting Pilot')).toBeChecked());
  });
});
