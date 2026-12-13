import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { LossSummary } from './LossSummary';
import { useMarketHub } from '@/features/market/hub';
import type { KillmailDetail } from '@/lib/zkillboard';
import { getTradeHub } from '@/market/hubs';

const prices = vi.hoisted(() => vi.fn());

vi.mock('@/market/prices', () => ({ getHubPrices: prices }));
vi.mock('@/features/abyssal/mutaplasmidData', () => ({ useMutaplasmidLookup: () => null }));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: () => Promise.resolve({ 3: { name: 'Rifter Plate' }, 4: { name: 'Hail S' } }),
}));
vi.mock('@/features/character/wallet', () => ({ loadWalletJournal: vi.fn(async () => null) }));

const detail = {
  time: '2026-10-01T10:30:00Z',
  victim: { ship_type_id: 587, items: [] },
  victimParty: null,
} as unknown as KillmailDetail;

beforeEach(() => {
  prices.mockReset();
  prices.mockResolvedValue(new Map([[587, { sellMin: 1_000_000 }]]));
});

describe('LossSummary', () => {
  it('prices at Jita whatever the Settings hub is, and does not refetch when it changes', async () => {
    useMarketHub.setState({ value: 'amarr' });
    render(<LossSummary detail={detail} zkbValue={null} />);
    expect(await screen.findByText('What it cost, at Jita buy-now prices')).toBeTruthy();
    expect(prices).toHaveBeenCalledTimes(1);
    expect(prices.mock.calls[0][0].id).toBe('jita');

    useMarketHub.setState({ value: 'hek' });
    await screen.findByText('What it cost, at Jita buy-now prices');
    expect(prices).toHaveBeenCalledTimes(1);
  });

  it('names the items the hub has no price for', async () => {
    const items = [3, 4].map((item_type_id) => ({ item_type_id, flag: 5, quantity_dropped: 1 }));
    render(
      <LossSummary
        detail={{ ...detail, victim: { ship_type_id: 587, items } } as unknown as KillmailDetail}
        zkbValue={null}
      />
    );
    expect(
      await screen.findByText(
        'Rifter Plate and Hail S have no buy-now price here and count as zero.'
      )
    ).toBeTruthy();
  });

  it('prices at the hub and Price Percent a caller passes', async () => {
    render(
      <LossSummary
        detail={detail}
        zkbValue={null}
        pricing={{ hub: getTradeHub('amarr')!, percent: 50 }}
      />
    );
    expect(await screen.findByText('What it cost, at 50% of Amarr buy-now prices')).toBeTruthy();
    expect(prices.mock.calls[0][0].id).toBe('amarr');
    expect(screen.getAllByText('500,000').length).toBeGreaterThan(0);
  });
});
