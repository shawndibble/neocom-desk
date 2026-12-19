import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => phone.value }));
const prices = new Map<number, { sellMin: number | null; buyMax: number | null }>();
const stock = vi.hoisted(() => ({ units: 0 }));
vi.mock('@/sde/loadSde', () => ({
  loadReprocessing: async () => ({
    '28430': { portionSize: 100, materials: [{ typeID: 34, quantity: 400 }] },
  }),
  loadCompressedOreTypeIds: async () => ({ '1230': 28430 }),
  loadTypes: async () => ({ '28430': { volume: 0.15 }, '34': { volume: 0.01 } }),
}));
vi.mock('@/market/prices', () => ({ getHubPrices: async () => prices }));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () =>
    new Map([
      [28430, 'Compressed Veldspar'],
      [34, 'Tritanium'],
    ]),
}));
vi.mock('@/features/character/characterModifiers', () => ({
  loadCharacterModifiers: async () => ({ skills: {} }),
}));
const depth = vi.hoisted(() => ({ value: new Map<number, unknown>() }));
vi.mock('../depthPriceLoader', () => ({ loadDepthPrices: async () => depth.value }));
vi.mock('../useDetectedOwnedStock', () => ({ useOwnedStockSnapshot: () => ({}) }));
vi.mock('@/features/loyalty/TradeHubSelect', () => ({
  TradeHubSelect: ({ onValueChange }: { onValueChange: (id: string) => void }) => (
    <button type="button" onClick={() => onValueChange('amarr')}>
      switch hub
    </button>
  ),
}));
const detection = vi.hoisted(() => ({
  detectedStock: new Map(),
  detection: {
    scopedQuantityFor: (id: number) => (id === 28430 ? stock.units : 0),
    locationLabelFor: () => 'Amarr VIII',
    incompleteCharacters: [] as string[],
  },
}));
vi.mock('../usePlanOwnedStock', () => ({ usePlanStockDetection: () => detection }));

import { MineralSourcingDialog } from './MineralSourcingDialog';

const needs = { 34: 1000 };
const renderDialog = () =>
  render(
    <MemoryRouter>
      <MineralSourcingDialog
        open
        onClose={vi.fn()}
        hub={DEFAULT_TRADE_HUB}
        needs={needs}
        plan={{}}
        corpOwnedStock={{ available: false } as never}
      />
    </MemoryRouter>
  );

beforeEach(() => {
  phone.value = false;
  stock.units = 0;
  depth.value = new Map();
  prices.clear();
  prices.set(28430, { sellMin: 5, buyMax: 4 });
  prices.set(34, { sellMin: 6, buyMax: 5 });
});

describe('MineralSourcingDialog', () => {
  it('lists the ore to buy when ore is cheaper', async () => {
    renderDialog();
    expect((await screen.findAllByText('Compressed Veldspar')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.getByText(/No ore in this plan's stock locations/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
  });

  it('selects minerals when they are cheaper and still copies a buy list', async () => {
    prices.set(34, { sellMin: 1, buyMax: 1 });
    renderDialog();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.queryByText('Compressed Veldspar')).toBeNull();
    expect(screen.getByText('1,000 bought as minerals')).toBeTruthy();
  });

  it('buys minerals when the hub lists fewer units of the ore than the route needs', async () => {
    depth.value = new Map([[28430, { need: 500, filled: 100, avg: 5, covered: false }]]);
    renderDialog();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.queryByText('Compressed Veldspar')).toBeNull();
    expect(screen.queryByText(/lists fewer units/)).toBeNull();
  });

  it('warns when the hub lists too few of a mineral being bought', async () => {
    prices.set(34, { sellMin: 1, buyMax: 1 });
    depth.value = new Map([[34, { need: 1000, filled: 10, listed: 10, avg: 1, covered: false }]]);
    renderDialog();
    expect(
      await screen.findByRole('img', { name: /lists 10 of the 1,000 needed, so 990 are missing/ })
    ).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Tritanium' })[0]).toBeTruthy();
  });

  it('keeps the hub picker while another hub is being priced', async () => {
    renderDialog();
    await screen.findByRole('button', { name: 'Copy buy list' });
    fireEvent.click(screen.getByRole('button', { name: 'switch hub' }));
    expect(screen.getByRole('button', { name: 'switch hub' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
  });

  it('picks what to buy from select boxes and groups minerals by source on a phone', async () => {
    phone.value = true;
    renderDialog();
    expect(await screen.findByText('From bought ore')).toBeTruthy();
    for (const name of ['Buy the rest as', 'Optimise for']) {
      expect(screen.getByRole('combobox', { name })).toBeTruthy();
    }
    fireEvent.click(screen.getByText('Compressed Veldspar').closest('tr')!);
    expect(screen.getAllByText('Tritanium').length).toBeGreaterThan(1);
  });

  it('reprocesses owned ore first, and buys it all again when unticked', async () => {
    stock.units = 1000;
    renderDialog();
    expect(await screen.findByText('Your ore covers everything. Nothing to buy.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy reprocess list' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
  });

  it('moves ore that is not needed behind a toggle and brings it back when ticked', async () => {
    stock.units = 1000;
    renderDialog();
    await screen.findByRole('button', { name: 'Copy reprocess list' });
    expect(screen.queryByText(/other ores? not needed/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    const toggle = await screen.findByRole('button', { name: /1 other ore not needed/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    fireEvent.click(await screen.findByRole('checkbox'));
    expect(await screen.findByRole('button', { name: 'Copy reprocess list' })).toBeTruthy();
    expect(screen.queryByText(/other ores? not needed/)).toBeNull();
  });
});
