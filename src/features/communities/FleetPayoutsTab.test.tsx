import { DAY_MS } from '@/lib/age';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { FleetPayout, FleetShare } from '@/engine/communities/fleetPayouts';

const store = vi.hoisted(() => ({
  loadFleetShares: vi.fn(),
  loadMyFleetShare: vi.fn(),
  createFleetPayout: vi.fn(),
  setFleetShareDone: vi.fn(),
  removeFleetPayout: vi.fn(),
}));
vi.mock('./fleetPayoutStore', () => store);
const roster = vi.hoisted(() => ({ resolveFleetRoster: vi.fn() }));
vi.mock('./fleetRoster', () => roster);
const market = vi.hoisted(() => ({ appraisePaste: vi.fn() }));
vi.mock('@/features/market/appraisalData', () => market);
const wallet = vi.hoisted(() => ({
  hasWalletScope: vi.fn(async () => true),
  loadWalletJournalHistory: vi.fn(async () => ({ cached: { data: [] as unknown[] } })),
}));
vi.mock('@/features/character/wallet', () => wallet);

import { FleetPayoutsTab } from './FleetPayoutsTab';

const NOW = 100 * DAY_MS;
const payout = (over: Partial<FleetPayout>): FleetPayout => ({
  id: 'p1',
  ownerUid: 'char:1',
  ownerName: 'Me Boss',
  name: 'Tuesday fleet',
  totalIsk: 1_000_000,
  holdBackPct: 10,
  rule: 'equal',
  memberUids: [],
  shareCount: 3,
  paidCount: 1,
  createdAt: NOW - DAY_MS,
  expiresAt: NOW + 29 * DAY_MS,
  ...over,
});
const share = (over: Partial<FleetShare>): FleetShare => ({
  id: '0',
  pilotName: 'Aria Voss',
  characterId: 11,
  memberUid: 'char:11',
  weight: 1,
  isk: 300_000,
  paid: false,
  paidAt: 0,
  ...over,
});

function renderTab(payouts: FleetPayout[] | null, onReload = vi.fn()) {
  const view = render(
    <MemoryRouter>
      <FleetPayoutsTab
        characterId={1}
        communityId="c1"
        myUid="char:1"
        members={[{ uid: 'char:11', characterName: 'Aria Voss', joinedAt: 0, libraryAsOf: null }]}
        payouts={payouts}
        failed={false}
        now={NOW}
        onReload={onReload}
      />
    </MemoryRouter>
  );
  return { onReload, unmount: view.unmount };
}

const donation = (over: Record<string, unknown>) => ({
  id: 77,
  date: new Date(NOW).toISOString(),
  ref_type: 'player_donation',
  description: '',
  amount: -300_000,
  first_party_id: 1,
  second_party_id: 11,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  wallet.loadWalletJournalHistory.mockResolvedValue({ cached: { data: [] } });
});

describe('FleetPayoutsTab', () => {
  it('says when there are none', () => {
    renderTab([]);
    expect(screen.getByText('No payouts yet')).toBeInTheDocument();
  });

  it('shows the boss progress, a listed Member only their own share, and hides the rest', async () => {
    store.loadMyFleetShare.mockResolvedValue(share({ isk: 123_456, paid: true }));
    renderTab([
      payout({ id: 'p1' }),
      payout({
        id: 'p2',
        name: 'Their fleet',
        ownerUid: 'char:9',
        ownerName: 'Dax',
        memberUids: ['char:1'],
      }),
      payout({ id: 'p3', name: 'Not mine', ownerUid: 'char:9', ownerName: 'Dax' }),
    ]);
    expect(screen.getByText('1 of 3 paid')).toBeInTheDocument();
    expect(await screen.findByText('123,456 ISK')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Boss: Dax')).toBeInTheDocument();
    expect(screen.queryByText('Not mine')).not.toBeInTheDocument();
    expect(store.loadMyFleetShare).toHaveBeenCalledTimes(1);
    expect(store.loadMyFleetShare).toHaveBeenCalledWith(1, 'c1', 'p2');
  });

  it('boss toggles a share paid, then reloads', async () => {
    store.loadFleetShares.mockResolvedValue([
      share({ id: '0' }),
      share({ id: '1', pilotName: 'Dax', memberUid: null, characterId: null }),
    ]);
    store.setFleetShareDone.mockResolvedValue(undefined);
    const { onReload } = renderTab([payout({})]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    const box = await screen.findByRole('checkbox', { name: 'Paid: Aria Voss' });
    expect(screen.getByText('Typed name')).toBeInTheDocument();
    await userEvent.click(box);
    await waitFor(() =>
      expect(store.setFleetShareDone).toHaveBeenCalledWith(1, 'c1', 'p1', '0', true)
    );
    await waitFor(() => expect(onReload).toHaveBeenCalled());
    expect(store.loadFleetShares).toHaveBeenCalledTimes(2);
  });

  it('a Member opening a payout sees their own share and the boss', async () => {
    store.loadMyFleetShare.mockResolvedValue(share({ isk: 500, pilotName: 'Me Pilot' }));
    renderTab([payout({ ownerUid: 'char:9', ownerName: 'Dax', memberUids: ['char:1'] })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Pilot: Me Pilot')).toBeInTheDocument();
    expect(within(dialog).getByText('Not paid yet')).toBeInTheDocument();
    expect(store.loadFleetShares).not.toHaveBeenCalled();
  });

  it('boss sees a share sent in game, linked to the journal entry, and ticks it once', async () => {
    let paid = false;
    store.loadFleetShares.mockImplementation(async () => [share({ id: '0', paid })]);
    store.setFleetShareDone.mockImplementation(
      async (_c: number, _co: string, _p: string, _s: string, value: boolean) => {
        paid = value;
      }
    );
    wallet.loadWalletJournalHistory.mockResolvedValue({ cached: { data: [donation({})] } });
    const { onReload } = renderTab([payout({ id: 'auto1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    const link = await screen.findByRole('link', { name: /^Sent in game · / });
    expect(link).toHaveAttribute('href', '/wallet/journal?highlight=77');
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Paid: Aria Voss' })).toBeChecked()
    );
    expect(store.setFleetShareDone).toHaveBeenCalledTimes(1);
    expect(store.setFleetShareDone).toHaveBeenCalledWith(1, 'c1', 'auto1', '0', true);
    expect(onReload).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Paid: Aria Voss' }));
    await waitFor(() =>
      expect(store.setFleetShareDone).toHaveBeenLastCalledWith(1, 'c1', 'auto1', '0', false)
    );
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Paid: Aria Voss' })).not.toBeChecked()
    );
    expect(store.setFleetShareDone).toHaveBeenCalledTimes(2);
  });

  it('remembers a hand untick across a reopen, so the share is not ticked again', async () => {
    let paid = false;
    store.loadFleetShares.mockImplementation(async () => [share({ id: '0', paid })]);
    store.setFleetShareDone.mockImplementation(
      async (_c: number, _co: string, _p: string, _s: string, value: boolean) => {
        paid = value;
      }
    );
    wallet.loadWalletJournalHistory.mockResolvedValue({ cached: { data: [donation({})] } });
    const first = renderTab([payout({ id: 'reopen1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    const box = await screen.findByRole('checkbox', { name: 'Paid: Aria Voss' });
    await waitFor(() => expect(box).toBeChecked());
    await userEvent.click(box);
    await waitFor(() => expect(box).not.toBeChecked());
    first.unmount();

    renderTab([payout({ id: 'reopen1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    await screen.findByRole('link', { name: /^Sent in game · / });
    expect(screen.getByRole('checkbox', { name: 'Paid: Aria Voss' })).not.toBeChecked();
    expect(store.setFleetShareDone).toHaveBeenCalledTimes(2);
  });

  it('a failed auto-tick shows the error and is tried again on the next open', async () => {
    store.loadFleetShares.mockResolvedValue([share({ id: '0' })]);
    store.setFleetShareDone.mockRejectedValue(new Error('offline'));
    wallet.loadWalletJournalHistory.mockResolvedValue({ cached: { data: [donation({})] } });
    const first = renderTab([payout({ id: 'fail1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    expect(await screen.findByText("Couldn't update that share. Try again.")).toBeInTheDocument();
    expect(store.setFleetShareDone).toHaveBeenCalledTimes(1);
    first.unmount();

    renderTab([payout({ id: 'fail1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    await waitFor(() => expect(store.setFleetShareDone).toHaveBeenCalledTimes(2));
  });

  it('a partial auto-tick failure ticks the rest and does not retry in the same open', async () => {
    const paid = new Set<string>();
    store.loadFleetShares.mockImplementation(async () => [
      share({ id: 'a', paid: paid.has('a') }),
      share({ id: 'b', pilotName: 'Bo', characterId: 12, paid: paid.has('b') }),
    ]);
    store.setFleetShareDone.mockImplementation(
      async (_c: number, _co: string, _p: string, id: string) => {
        if (id === 'b') throw new Error('nope');
        paid.add(id);
      }
    );
    wallet.loadWalletJournalHistory.mockResolvedValue({
      cached: { data: [donation({ id: 1 }), donation({ id: 2, second_party_id: 12 })] },
    });
    const { onReload } = renderTab([payout({ id: 'partial1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    expect(await screen.findByText("Couldn't update that share. Try again.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Paid: Aria Voss' })).toBeChecked()
    );
    expect(screen.getByRole('checkbox', { name: 'Paid: Bo' })).not.toBeChecked();
    expect(onReload).toHaveBeenCalled();
    expect(store.setFleetShareDone).toHaveBeenCalledTimes(2);
  });

  it('the boss’s own share reads as kept and is ticked', async () => {
    store.loadFleetShares.mockResolvedValue([
      share({ id: 'me', pilotName: 'Me Boss', characterId: 1, memberUid: 'char:1' }),
    ]);
    store.setFleetShareDone.mockResolvedValue(undefined);
    renderTab([payout({ id: 'kept1' })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    expect(await screen.findByText('Your share, kept')).toBeInTheDocument();
    await waitFor(() =>
      expect(store.setFleetShareDone).toHaveBeenCalledWith(1, 'c1', 'kept1', 'me', true)
    );
  });

  it('a Member sees their share received in their wallet before the boss ticks it', async () => {
    store.loadMyFleetShare.mockResolvedValue(share({ isk: 500, pilotName: 'Me Pilot' }));
    wallet.loadWalletJournalHistory.mockResolvedValue({
      cached: {
        data: [donation({ id: 88, amount: 500, first_party_id: 9, second_party_id: 1 })],
      },
    });
    renderTab([payout({ ownerUid: 'char:9', ownerName: 'Dax', memberUids: ['char:1'] })]);
    await userEvent.click(screen.getByText('Tuesday fleet'));
    const dialog = await screen.findByRole('dialog');
    const link = await within(dialog).findByRole('link', { name: /^Received in your wallet · / });
    expect(link).toHaveAttribute('href', '/wallet/journal?highlight=88');
    expect(within(dialog).getByText('Paid')).toBeInTheDocument();
  });

  it('composes a payout: roster, priced loot, preview, create', async () => {
    roster.resolveFleetRoster.mockResolvedValue([
      { pilotName: 'Aria Voss', characterId: 11, isMember: true, notFound: false },
      { pilotName: 'Zed', characterId: null, isMember: false, notFound: true },
    ]);
    market.appraisePaste.mockResolvedValue({
      appraisal: { totals: { buy: 1_000_000, sell: 2_000_000 }, rows: [] },
      unmatched: [{ name: 'junk', lines: [3] }],
      pricesUnreachable: false,
    });
    store.createFleetPayout.mockResolvedValue({ payoutId: 'new1' });
    store.loadFleetShares.mockResolvedValue([]);
    const { onReload } = renderTab([]);
    await userEvent.click(screen.getByRole('button', { name: 'New payout' }));
    const dialog = await screen.findByRole('dialog');
    const create = within(dialog).getByRole('button', { name: 'Create payout' });
    expect(create).toHaveAttribute('aria-disabled', 'true');

    await userEvent.type(within(dialog).getByLabelText('Name'), 'Havens');
    await userEvent.type(
      within(dialog).getByLabelText(/Paste the fleet list/),
      'Aria Voss{Enter}Zed'
    );
    expect(
      await within(dialog).findByText('Member', undefined, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Typed name')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Paste the loot'), '1 Tritanium');
    expect(
      await within(dialog).findByText('Loot value: 1,000,000 ISK', undefined, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Not in the total (not recognised or no price): junk')
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText('450,000 ISK')).toHaveLength(2);

    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Include Zed' }));
    expect(within(dialog).getByText('900,000 ISK')).toBeInTheDocument();

    expect(create).toBeEnabled();
    await userEvent.click(create);
    await waitFor(() => expect(store.createFleetPayout).toHaveBeenCalledTimes(1));
    expect(store.createFleetPayout).toHaveBeenCalledWith(1, 'c1', {
      name: 'Havens',
      totalIsk: 1_000_000,
      holdBackPct: 10,
      rule: 'equal',
      shares: [{ pilotName: 'Aria Voss', characterId: 11, weight: 1, isk: 900_000 }],
    });
    await waitFor(() => expect(onReload).toHaveBeenCalled());
  }, 9000);

  it('keeps Create off when the ESI name check fails', async () => {
    roster.resolveFleetRoster.mockRejectedValue(new Error('esi down'));
    market.appraisePaste.mockResolvedValue({
      appraisal: { totals: { buy: 1_000_000, sell: 2_000_000 }, rows: [] },
      unmatched: [],
      pricesUnreachable: false,
    });
    renderTab([]);
    await userEvent.click(screen.getByRole('button', { name: 'New payout' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Havens');
    await userEvent.type(within(dialog).getByLabelText(/Paste the fleet list/), 'Aria Voss');
    await userEvent.type(within(dialog).getByLabelText('Paste the loot'), '1 Tritanium');
    expect(
      await within(dialog).findByText(/Couldn't check the pilots/, undefined, { timeout: 3000 })
    ).toBeInTheDocument();
    await within(dialog).findByText('Loot value: 1,000,000 ISK', undefined, { timeout: 3000 });
    expect(within(dialog).getByRole('button', { name: 'Create payout' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  }, 9000);
});
