import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { JournalDescriptionCell } from './JournalDescriptionCell';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { useInsuranceLossModalStore } from '@/stores/insuranceLossModal';

vi.mock('./npcFactions', () => ({
  loadNpcFactions: vi.fn(
    async () =>
      new Map<number, string | null>([
        [16938, 'Blood Raiders'],
        [17039, 'Serpentis'],
        [17594, null],
      ])
  ),
}));

function entry(overrides: Partial<WalletJournalEntry> = {}): WalletJournalEntry {
  return {
    id: 1,
    date: '2026-08-02T12:00:00Z',
    ref_type: 'bounty_prize',
    description: 'Bounty prize',
    ...overrides,
  };
}

const ONE_ENTRY = { href: '/mining/tax?tax.entry=a1', date: '2026-09-04', taxOwed: 1_200_000 };

describe('JournalDescriptionCell', () => {
  it('renders only the description when there is nothing extra to show', () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell entry={entry()} transaction={undefined} itemName="" />
      </MemoryRouter>
    );
    expect(container).toHaveTextContent('Bounty prize');
    expect(container.querySelector('div')).toBeNull();
  });

  it("names a daily goal payout's goal instead of printing its message id", () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'daily_goal_payouts', description: '-', reason: '1004953' })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(container.textContent).toBe('Complete 3 Jumps');
  });

  it('falls back to a plain label for a daily goal it has no name for', async () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'daily_goal_payouts', description: '-', reason: '999' })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(container).toHaveTextContent('Daily goal');
    expect(container).not.toHaveTextContent('999');
    await userEvent.hover(screen.getByText('Daily goal'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Goal id 999');
  });

  it("drops an achievement reward's reason, which only names the source", () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({
            description: 'Reward for reaching an achievement milestone',
            reason: 'eve-achievements',
          })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(container.textContent).toBe('Reward for reaching an achievement milestone');
  });

  it('shows a non-empty reason as a second line', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ description: 'Corp tax', reason: 'moon tax Aug' })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(screen.getByText('moon tax Aug')).toBeInTheDocument();
  });

  it("sums a bounty line's kills per pirate faction instead of printing ESI's raw type ids", async () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({
            ref_type: 'bounty_prizes',
            reason: '16938: 3,17039: 2,17594: 1,16952: 1',
          })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(
      await screen.findByText('Blood Raiders ×3 · Serpentis ×2 · Other ×2')
    ).toBeInTheDocument();
    expect(container).not.toHaveTextContent('16938');
  });

  it('links a contract-reward row to the contract history, highlighted', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ context_id_type: 'contract_id', context_id: 42 })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/contracts/history?highlight=42');
  });

  it('does not link a row whose context is not a contract', () => {
    const { container } = render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ context_id_type: 'market_transaction_id', context_id: 42 })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(container.querySelector('a')).toBeNull();
  });

  it('links contract id 0 — a falsy value that is still a real id', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ context_id_type: 'contract_id', context_id: 0 })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/contracts/history?highlight=0');
  });

  it('shows the reason line and the contract link together', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({
            reason: 'moon tax Aug',
            context_id_type: 'contract_id',
            context_id: 7,
          })}
          transaction={undefined}
          itemName=""
        />
      </MemoryRouter>
    );
    expect(screen.getByText('moon tax Aug')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/contracts/history?highlight=7');
  });
  it('links a line a pilot tied to a mining tax payment back to that tax row', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'player_donation', description: 'Donation' })}
          transaction={undefined}
          itemName=""
          miningTaxEntries={[ONE_ENTRY]}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /mining tax/i })).toHaveAttribute(
      'href',
      '/mining/tax?tax.entry=a1'
    );
  });

  it('lists one link per tax entry a payment settled, each on its own line', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'player_donation', reason: 'Moon tax' })}
          transaction={undefined}
          itemName=""
          miningTaxEntries={[
            ONE_ENTRY,
            { href: '/mining/tax?tax.entry=a2', date: '2026-09-05', taxOwed: 800_000 },
            { href: '/mining/tax?tax.entry=a3', date: '2026-09-06', taxOwed: 500_000 },
          ]}
        />
      </MemoryRouter>
    );
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/mining/tax?tax.entry=a1',
      '/mining/tax?tax.entry=a2',
      '/mining/tax?tax.entry=a3',
    ]);
    expect(links[0]).toHaveTextContent('Mining tax 2026-09-04 · 1,200,000 ISK');
    const textEl = screen.getByText('Moon tax');
    expect(textEl.closest('a')).toBeNull();
  });

  it('shows the share a payment applied to a day it only partly paid', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'player_donation', description: 'Donation' })}
          transaction={undefined}
          itemName=""
          miningTaxEntries={[
            { ...ONE_ENTRY, taxOwed: 19_424_052, applied: 2_205_546 },
            {
              href: '/mining/tax?tax.entry=a2',
              date: '2026-09-05',
              taxOwed: 3_720_727,
              applied: 3_720_727,
            },
          ]}
        />
      </MemoryRouter>
    );
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('Mining tax 2026-09-04 · 2,205,546 of 19,424,052 ISK');
    expect(links[1]).toHaveTextContent(/^Mining tax 2026-09-05 · 3,720,727 ISK$/);
  });

  it('keeps a partly paid day on its own line under a memo', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'player_donation', reason: 'Moon tax' })}
          transaction={undefined}
          itemName=""
          miningTaxEntries={[{ ...ONE_ENTRY, taxOwed: 19_424_052, applied: 2_205_546 }]}
        />
      </MemoryRouter>
    );
    const memo = screen.getByText('Moon tax');
    expect(memo.closest('a')).toBeNull();
    expect(screen.getByRole('link')).toHaveTextContent('2,205,546 of 19,424,052 ISK');
  });

  it('makes the memo line the link when a linked line has one', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell
          entry={entry({ ref_type: 'player_donation', reason: 'Moon tax 10-05 Ainsan' })}
          transaction={undefined}
          itemName=""
          miningTaxEntries={[ONE_ENTRY]}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Moon tax 10-05 Ainsan/ })).toHaveAttribute(
      'href',
      '/mining/tax?tax.entry=a1'
    );
  });

  it('shows no mining tax link for an unlinked line', () => {
    render(
      <MemoryRouter>
        <JournalDescriptionCell entry={entry()} transaction={undefined} itemName="" />
      </MemoryRouter>
    );
    expect(screen.queryByRole('link', { name: /mining tax/i })).toBeNull();
  });

  describe('insurance payout lines', () => {
    const payout = entry({
      ref_type: 'insurance',
      description: 'Insurance paid',
      amount: 5_000_000,
    });
    const renderCell = (e: WalletJournalEntry, lossCharacterId?: number) =>
      render(
        <MemoryRouter>
          <JournalDescriptionCell
            entry={e}
            transaction={undefined}
            itemName=""
            lossCharacterId={lossCharacterId}
          />
        </MemoryRouter>
      );

    it('opens the loss for a positive payout', async () => {
      renderCell(payout, 42);
      await userEvent.click(screen.getByRole('button', { name: 'View loss' }));
      expect(useInsuranceLossModalStore.getState().request).toEqual({
        payoutDate: '2026-08-02T12:00:00Z',
        characterId: 42,
      });
    });

    it('offers nothing without a Character to match against', () => {
      renderCell(payout);
      expect(screen.queryByRole('button', { name: 'View loss' })).toBeNull();
    });

    it('offers nothing on a premium (negative) line', () => {
      renderCell({ ...payout, amount: -100_000 }, 42);
      expect(screen.queryByRole('button', { name: 'View loss' })).toBeNull();
    });
  });
});
