import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { YieldDetailModal } from './YieldDetailModal';
import type { MiningYieldViewRow } from './overviewView';

const VELDSPAR = 1230;
const GAS = 25268;
const TRITANIUM = 34;
const SYSTEM = 30000142;

const typeNames = new Map([
  [VELDSPAR, 'Veldspar'],
  [GAS, 'Amber Cytoserocin'],
  [TRITANIUM, 'Tritanium'],
]);
const typeVolumes = new Map([
  [VELDSPAR, 0.1],
  [GAS, 10],
]);

function row(overrides: Partial<MiningYieldViewRow> = {}): MiningYieldViewRow {
  const base: Omit<MiningYieldViewRow, 'bySource'> = {
    characterId: 1,
    characterName: 'Miner Alt',
    entry: {
      characterId: 1,
      date: '2026-09-08',
      solarSystemId: SYSTEM,
      oreLines: [
        { typeId: VELDSPAR, quantity: 250 },
        { typeId: GAS, quantity: 40 },
      ],
    },
    valuation: {
      rawValue: 1000,
      refineValue: 1200,
      pricedAll: false,
      efficiency: 0.5,
      implantBonusPct: 0,
      lines: [
        {
          typeId: VELDSPAR,
          quantity: 250,
          rawValue: 1000,
          refineValue: 1200,
          refineOutputs: [{ typeId: TRITANIUM, quantity: 400 }],
          batches: 2,
          unitsLeftOver: 50,
          leftoverValue: 0,
          refineDetail: {
            portionSize: 100,
            materials: [{ typeId: TRITANIUM, quantity: 400 }],
            efficiency: 0.5,
          },
        },
        {
          typeId: GAS,
          quantity: 40,
          rawValue: 0,
          refineValue: 0,
          refineOutputs: [],
          batches: 0,
          unitsLeftOver: 0,
          leftoverValue: 0,
        },
      ],
    },
    materialUnitPrices: new Map([[TRITANIUM, 3]]),
    buyValue: 1000,
    sellValue: 1100,
    refineDelta: null,
    ...overrides,
  };
  const source = {
    prices: {
      buy: { unitPrices: new Map(), materialPrices: {} },
      sell: { unitPrices: new Map(), materialPrices: {} },
    },
    byValueOn: { buy: base.valuation, split: base.valuation, sell: base.valuation },
  };
  return { ...base, bySource: { mined: source, now: source } };
}

function renderModal(value = row(), { showRefining = true }: { showRefining?: boolean } = {}) {
  render(
    <MemoryRouter>
      <YieldDetailModal
        open
        onClose={() => {}}
        row={value}
        systemName="Jita"
        systemSecurity={0.9}
        typeNames={typeNames}
        typeVolumes={typeVolumes}
        showRefining={showRefining}
        valueBasis={{ hubName: 'Jita', valueOn: 'sell', pricesFrom: 'mined', percent: 100 }}
        today="2026-10-19"
      />
    </MemoryRouter>
  );
}

describe('YieldDetailModal', () => {
  it('names the day, the system and the character that mined it', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: /Mined 2026-09-08 — Jita/ })).toBeInTheDocument();
    expect(screen.getByText('Miner Alt')).toBeInTheDocument();
  });

  it('links the system to Route Safety and the pilot to Show Info', () => {
    renderModal();
    expect(screen.getByRole('link', { name: 'Jita' }).getAttribute('href')).toContain(
      String(SYSTEM)
    );
    expect(screen.getByRole('link', { name: 'Miner Alt' })).toBeInTheDocument();
  });

  it('lists each ore type with its units and m³', () => {
    renderModal();
    const ore = screen.getByRole('table', { name: 'Ore mined' });
    const veldspar = within(ore).getByRole('row', { name: /Veldspar/ });
    expect(within(veldspar).getByText('250')).toBeInTheDocument();
    expect(within(veldspar).getByText('25')).toBeInTheDocument();
  });

  it('shows an unpriced line as an em dash, never as zero ISK', () => {
    renderModal();
    const ore = screen.getByRole('table', { name: 'Ore mined' });
    const gas = within(ore).getByRole('row', { name: /Amber Cytoserocin/ });
    expect(within(gas).getAllByText('—')).toHaveLength(2);
  });

  it('shows an em dash in both summary tiles when nothing on the day is priced (#3095)', () => {
    const base = row();
    renderModal(
      row({ valuation: { ...base.valuation, rawValue: 0, refineValue: 0, pricedAll: false } })
    );
    const sellRaw = screen.getByText('Sell as ore').closest('div') as HTMLElement;
    const refine = screen.getByText('Refine, then sell').closest('div') as HTMLElement;
    expect(within(sellRaw).getByText('—')).toBeInTheDocument();
    expect(within(refine).getByText('—')).toBeInTheDocument();
  });

  it('keeps the figures on a partly priced day (#3095)', () => {
    renderModal();
    const sellRaw = screen.getByText('Sell as ore').closest('div') as HTMLElement;
    expect(within(sellRaw).queryByText('—')).not.toBeInTheDocument();
    expect(within(sellRaw).getByText(/1,000/)).toBeInTheDocument();
  });

  it('keeps both tables plain tables on a phone (compare across columns)', () => {
    renderModal();
    expect(screen.getByRole('table', { name: 'Ore mined' })).not.toHaveClass('dt-stack');
    expect(screen.getByRole('table', { name: 'Refines into' })).not.toHaveClass('dt-stack');
  });

  it('links each ore and refined-material name to its Market listing (#1462)', () => {
    renderModal();
    const ore = screen.getByRole('table', { name: 'Ore mined' });
    expect(within(ore).getByRole('link', { name: 'Veldspar' })).toHaveAttribute(
      'href',
      expect.stringContaining(`type=${VELDSPAR}`)
    );
    const refined = screen.getByRole('table', { name: 'Refines into' });
    expect(within(refined).getByRole('link', { name: 'Tritanium' })).toHaveAttribute(
      'href',
      expect.stringContaining(`type=${TRITANIUM}`)
    );
  });

  it('folds every line into what the whole day refines into', () => {
    renderModal();
    const refined = screen.getByRole('table', { name: 'Refines into' });
    const tritanium = within(refined).getByRole('row', { name: /Tritanium/ });
    expect(within(tritanium).getByText('400')).toBeInTheDocument();
  });

  it('says how many units fall short of a whole batch', () => {
    renderModal();
    expect(screen.getByText(/50 units in part batches, at the ore price/)).toBeInTheDocument();
  });

  it('adds minerals, tax and part batches up to the refined value', () => {
    const base = row();
    const [veldspar, gas] = base.valuation.lines;
    renderModal(
      row({
        valuation: {
          ...base.valuation,
          refineValue: 1250,
          lines: [{ ...veldspar, refineValue: 1250, leftoverValue: 100 }, gas],
        },
      })
    );

    const sum = screen.getByText('Minerals').closest('dl') as HTMLElement;
    expect(within(sum).getByText('Minerals').nextSibling).toHaveTextContent('1,200');
    expect(within(sum).getByText(/Reprocessing tax/).nextSibling).toHaveTextContent('-50');
    expect(within(sum).getByText(/part batches/).nextSibling).toHaveTextContent('100');
    expect(within(sum).getByText('Refined value').nextSibling).toHaveTextContent('1,250');
  });

  it('says nothing about an implant when none is fitted', () => {
    renderModal();
    expect(screen.queryByText(/fitted refining implant/)).not.toBeInTheDocument();
  });

  it("names the fitted refining implant's bonus (issue #1227)", () => {
    renderModal(row({ valuation: { ...row().valuation, implantBonusPct: 2 } }));
    expect(
      screen.getByText(
        "Includes the active clone's fitted refining implant, +2% to ore and ice yield."
      )
    ).toBeInTheDocument();
  });

  it('marks the exit worth more as the suggested one, and signs the gain', () => {
    renderModal();
    expect(screen.getByText('Refine, then sell')).toHaveClass('text-accent');
    expect(screen.getByText('Sell as ore')).not.toHaveClass('text-accent');
    expect(screen.getByText(/\+20\.0% over selling as ore/)).toBeInTheDocument();
  });

  it('suggests selling raw, and reddens the shortfall, when refining loses', () => {
    const losing = row();
    losing.valuation = { ...losing.valuation, rawValue: 1200, refineValue: 1000 };
    renderModal(losing);
    expect(screen.getByText('Sell as ore')).toHaveClass('text-accent');
    expect(screen.getByText('Refining loses')).toBeInTheDocument();
    expect(screen.getByText(/-16\.7% against selling as ore/)).toBeInTheDocument();
  });

  it('greens the higher of a line’s raw and refined value', () => {
    renderModal();
    const ore = screen.getByRole('table', { name: 'Ore mined' });
    const veldspar = within(ore).getByRole('row', { name: /Veldspar/ });
    expect(
      within(veldspar).getByText('1,200 ISK', { selector: '.sr-only' }).parentElement
    ).toHaveClass('text-isk-pos');
    expect(
      within(veldspar).getByText('1,000 ISK', { selector: '.sr-only' }).parentElement
    ).not.toHaveClass('text-isk-pos');
  });

  it('suggests nothing on a day where nothing priced', () => {
    const unpriced = row();
    unpriced.valuation = {
      ...unpriced.valuation,
      rawValue: 0,
      refineValue: 0,
      lines: unpriced.valuation.lines.map((line) => ({ ...line, rawValue: 0, refineValue: 0 })),
    };
    renderModal(unpriced);
    expect(screen.getByText('Sell as ore')).not.toHaveClass('text-accent');
    expect(screen.getByText('Refine, then sell')).not.toHaveClass('text-accent');
    expect(screen.getByText('Refining vs. ore')).toBeInTheDocument();
    expect(screen.queryByText('Refining breaks even')).not.toBeInTheDocument();
  });

  it('states the mined-date price basis and the refining assumption', () => {
    renderModal();
    expect(screen.getByText(/Jita sell on 2026-09-08/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Reprocessing and Reprocessing Efficiency skills and your 50% facility base yield, giving 50.0% yield\. Then 0% reprocessing tax is taken off/
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/no price at this hub for this setting/)).toBeInTheDocument();
  });

  describe('refining hidden (issue #1281)', () => {
    it('hides the refined-output section entirely', () => {
      renderModal(row(), { showRefining: false });
      expect(screen.queryByRole('table', { name: 'Refines into' })).not.toBeInTheDocument();
      expect(screen.queryByText('Refine, then sell')).not.toBeInTheDocument();
      expect(screen.queryByText(/over selling as ore/)).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Reprocessing and Reprocessing Efficiency skills/)
      ).not.toBeInTheDocument();
      const ore = screen.getByRole('table', { name: 'Ore mined' });
      expect(within(ore).queryByText('Refined value')).not.toBeInTheDocument();
    });
  });
});
