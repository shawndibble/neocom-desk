import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { TooltipProvider } from '@/components/ui';
import { useMarketHub } from '@/features/market/hub';
import { TripJumpTotals } from './LegWays';

const OXYGEN = 17887;
const THANATOS = 23911;
const JITA = 30000142;

const onHand = vi.fn();
const prices = vi.fn();
const write = vi.fn();
vi.mock('./useFuelOnHand', () => ({ useFuelOnHand: () => onHand() }));
vi.mock('@/market/prices', () => ({ getHubPrices: (...args: unknown[]) => prices(...args) }));
vi.mock('@/lib/clipboard', () => ({ writeToClipboard: (text: string) => write(text) }));
vi.mock('@/sde/marketTypesById', () => ({
  loadMarketTypesById: async () =>
    new Map([
      [OXYGEN, { typeId: OXYGEN, name: 'Oxygen Isotopes', volume: 0.15 }],
      [THANATOS, { typeId: THANATOS, name: 'Thanatos', volume: 1 }],
    ]),
}));
const typeInfo = vi.fn();
vi.mock('@/sde/loadTypeInfo', () => ({ loadTypeInfo: (id: number) => typeInfo(id) }));

const JUMP = {
  jumps: 4,
  totalLy: 15.1,
  fuel: 18400,
  fatigueMinutes: 26,
  arriveMinutes: 7,
  waits: [],
};
const FUEL = { typeId: OXYGEN, shipTypeId: THANATOS, systemId: JITA, systemName: 'Jita' };

const ready = (data: unknown) => ({ status: 'ready', data, retry: () => {} });
const holdings = (
  total: number,
  places: { name: string | null; quantity: number; ship?: { bay: 'fuel' | 'cargo' } }[]
) =>
  ready({
    total,
    holdings: places.map((p, i) => ({
      key: String(i),
      locationType: 'station',
      locationId: 60003760,
      name: p.name,
      quantity: p.quantity,
      ship: p.ship ? { typeId: THANATOS, characterName: 'Tobin', ...p.ship } : null,
    })),
  });

function setup() {
  render(
    <TooltipProvider>
      <TripJumpTotals jump={JUMP} fuel={FUEL} />
    </TooltipProvider>
  );
}

const fuelText = () => screen.getByText('Fuel', { selector: 'dt' }).nextElementSibling?.textContent;

describe('TripJumpTotals fuel check', () => {
  beforeEach(() => {
    useMarketHub.setState({ value: 'jita' });
    typeInfo.mockReset().mockResolvedValue({ attributes: [[1549, 400]] });
    prices.mockReset().mockResolvedValue(new Map([[OXYGEN, { sellMin: 500 }]]));
    write.mockReset().mockResolvedValue(undefined);
    onHand.mockReset();
  });

  it('names the isotope and says all on hand when stock covers the trip', async () => {
    onHand.mockReturnValue(holdings(20000, [{ name: 'Jita IV', quantity: 20000 }]));
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes · all on hand'));
    expect(screen.queryByRole('button', { name: /multibuy/i })).toBeNull();
  });

  it('shows the shortfall, the tooltip lines, and copies the shortfall as a multibuy', async () => {
    onHand.mockReturnValue(
      holdings(12200, [
        { name: 'Jita IV', quantity: 9000 },
        { name: null, quantity: 3200, ship: { bay: 'fuel' } },
      ])
    );
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes · 6,200 short'));
    await userEvent.hover(screen.getByText(/18,400 Oxygen Isotopes/));
    const tip = (await screen.findAllByText(/Needs 2,760 m³/))[0];
    expect(tip).toHaveTextContent(
      'Needs 2,760 m³; the fuel bay holds 400 m³. Carry 2,360 m³ in the cargo hold.'
    );
    expect(
      screen.getAllByText("12,200 in Jita: 9,000 in Jita IV, 3,200 in Tobin's Thanatos fuel bay")[0]
    ).toBeInTheDocument();
    expect(screen.getAllByText('Trip fuel ≈ 9,200,000 ISK at Jita prices')[0]).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy shortfall as multibuy' }));
    expect(write).toHaveBeenCalledWith('Oxygen Isotopes 6200');
  });

  it('says the fuel fits when the bay is big enough, and caps places at three', async () => {
    typeInfo.mockResolvedValue({ attributes: [[1549, 5000]] });
    onHand.mockReturnValue(
      holdings(10, [
        { name: 'A', quantity: 4 },
        { name: 'B', quantity: 3 },
        { name: 'C', quantity: 2 },
        { name: 'D', quantity: 1 },
      ])
    );
    setup();
    await waitFor(() => expect(fuelText()).toContain('Oxygen Isotopes'));
    await userEvent.hover(screen.getByText(/18,400 Oxygen Isotopes/));
    expect(
      (await screen.findAllByText('Fits in the fuel bay (2,760 of 5,000 m³)'))[0]
    ).toBeInTheDocument();
    expect(screen.getAllByText(/and 1 more/)[0]).toBeInTheDocument();
  });

  it('leaves out the cost line when there is no price and the status when assets are unreadable', async () => {
    prices.mockResolvedValue(new Map());
    onHand.mockReturnValue(ready(null));
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes'));
    expect(fuelText()).not.toMatch(/short|on hand/);
    await userEvent.hover(screen.getByText(/18,400 Oxygen Isotopes/));
    await screen.findAllByText(/Needs 2,760 m³/);
    expect(screen.queryByText(/Trip fuel/)).toBeNull();
  });
});
