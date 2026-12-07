import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { TooltipProvider } from '@/components/ui';
import { useMarketHub } from '@/features/market/hub';
import { LegBody, TripJumpTotals } from './LegWays';

const OXYGEN = 17887;
const THANATOS = 23911;
const JITA = 30000142;

const onHand = vi.fn();
const prices = vi.fn();
vi.mock('./useFuelOnHand', () => ({ useFuelOnHand: () => onHand() }));
vi.mock('@/market/prices', () => ({ getHubPrices: (...args: unknown[]) => prices(...args) }));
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
    onHand.mockReset();
  });

  it('names the isotope and says all on hand when stock covers the trip', async () => {
    onHand.mockReturnValue(holdings(20000, [{ name: 'Jita IV', quantity: 20000 }]));
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes · all on hand'));
    expect(prices).toHaveBeenCalledTimes(1);
    expect(typeInfo).toHaveBeenCalledTimes(1);
  });

  it('shows the shortfall and the tooltip lines, with no copy button', async () => {
    onHand.mockReturnValue(
      holdings(12200, [
        { name: 'Jita IV', quantity: 9000 },
        { name: null, quantity: 3200, ship: { bay: 'fuel' } },
      ])
    );
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes · 6,200 short'));
    await userEvent.hover(screen.getByText(/18,400 Oxygen Isotopes/));
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent(
      'Needs 2,760 m³; the fuel bay holds 400 m³. Carry 2,360 m³ in the cargo hold.'
    );
    expect(tip).toHaveTextContent('12,200 on hand in Jita');
    expect(tip).toHaveTextContent('9,000 · Jita IV');
    expect(tip).toHaveTextContent("3,200 · Tobin's Thanatos fuel bay");
    expect(tip).toHaveTextContent('Cost ≈ 9,200,000 ISK at Jita prices');
    expect(screen.queryByRole('button')).toBeNull();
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
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('Fits in the fuel bay (2,760 of 5,000 m³)');
    expect(tip).toHaveTextContent('and 1 more');
    expect(tip).not.toHaveTextContent('1 · D');
  });

  it('leaves out the cost line when there is no price and the status when assets are unreadable', async () => {
    prices.mockResolvedValue(new Map());
    onHand.mockReturnValue(ready(null));
    setup();
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes'));
    expect(fuelText()).not.toMatch(/short|on hand/);
    await userEvent.hover(screen.getByText(/18,400 Oxygen Isotopes/));
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent(/Needs 2,760 m³/);
    expect(tip).not.toHaveTextContent('Cost ≈');
  });

  it('leaves fuel off the trip line when one leg carries it', () => {
    onHand.mockReturnValue(holdings(20000, []));
    render(
      <TooltipProvider>
        <TripJumpTotals jump={JUMP} fuel={FUEL} hideFuel />
      </TooltipProvider>
    );
    expect(screen.queryByText('Fuel', { selector: 'dt' })).toBeNull();
    expect(screen.getByText('Arrive', { selector: 'dt' })).toBeInTheDocument();
  });

  it('puts the check on the in-use jump drive card', async () => {
    onHand.mockReturnValue(holdings(20000, [{ name: 'Jita IV', quantity: 20000 }]));
    const summary = {
      jumps: 10,
      highsec: 11,
      lowsec: 0,
      nullsec: 0,
      lowestSecurity: 0.5,
      shipKills: 0,
      podKills: 0,
      chokepoints: [],
    };
    const base = { pin: null, summary, holes: [], bridges: [] };
    const ways = [
      { ...base, kind: 'jump' as const, jump: JUMP, inUse: true },
      { ...base, kind: 'gates' as const, jump: null, inUse: false },
    ];
    render(
      <TooltipProvider>
        <LegBody
          leg={{
            from: 1,
            to: 2,
            rows: null,
            summary,
            ways,
            pin: '',
            pinNote: null,
          }}
          number={1}
          multiStop={false}
          nameOf={(id) => `S${id}`}
          now={0}
          holes="ready"
          bridges="off"
          onSetUpBridges={() => undefined}
          fuel={FUEL}
          onUse={() => undefined}
        >
          <p>table</p>
        </LegBody>
      </TooltipProvider>
    );
    await waitFor(() => expect(fuelText()).toContain('18,400 Oxygen Isotopes · all on hand'));
  });
});
