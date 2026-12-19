import { useRef, useState } from 'react';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { stubViewport } from '@/test/viewport';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import '@/i18n';
import { materialCostLines } from '@/engine/industry/sourcing';
import type {
  EffectiveMaterial,
  HubPrices,
  MaterialCostLine,
  MaterialSourcing,
  MaterialSourcingMap,
} from '@/engine/industry/types';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import type { PiData } from '@/sde/types';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { SkillGateVerdict } from '@/engine/industry/skillGate';
import { resolveMaterial } from '@/engine/industry/materialResolution';
import { applySourcingPatch } from '@/engine/industry/sourcingEdits';
import { MaterialsTable, type MaterialsTableHandle } from './MaterialsTable';
import type { GroupStockClaims } from '@/engine/industry/groupStockClaims';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import type { MaterialTableRow } from './subBuildPlan';
import type { OwnedStockDetection } from './ownedStockDetection';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import { bpcSourcingHref } from '@/features/bpcContracts/bpcSourcingUrl';
import { ItemActionsContext, type ItemActions } from '@/features/market/itemActions';
import { EMPTY_BLUEPRINT_CATALOG, type BlueprintCatalog } from './blueprintCatalog';
import { buildItemMenuProps } from './buildItemMenuProps';
import { useTableExport } from '@/components/ui/useTableExport';

function asRows(materials: readonly MaterialCostLine[]): MaterialTableRow[] {
  return materials.map((material) => ({ ...material, subBuilds: [] }));
}

vi.mock('@/sde/loadSde', () => ({
  loadPi: vi.fn(
    async () =>
      JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')) as PiData
  ),
}));

const NAMES: Record<number, string> = {
  34: 'Tritanium',
  35: 'Pyerite',
  9840: 'Mechanical Parts',
  9841: 'Widget Blueprint',
  3380: 'Industry',
};
const nameFor = (typeID: number) => NAMES[typeID] ?? `#${typeID}`;

const VOLUMES: Record<number, number> = {
  34: 0.01,
  35: 0.01,
  9840: 0.4,
};
const volumeFor = (typeID: number) => VOLUMES[typeID] ?? null;

const MATERIALS: readonly EffectiveMaterial[] = [
  { typeID: 34, baseQuantity: 1000, quantity: 1000 },
  { typeID: 35, baseQuantity: 200, quantity: 200 },
];
const HUB_PRICES: HubPrices = { 34: 5, 35: 10 };

interface HarnessProps {
  initial?: MaterialSourcingMap;
  hubPrices?: HubPrices;
  pricesReady?: boolean;
  onChange?: (typeID: number, patch: MaterialSourcing) => void;
  detection?: OwnedStockDetection;
  groupClaimsFor?: (typeID: number) => GroupStockClaims | null;
  depthFor?: (typeID: number) => DepthPrice | undefined;
}

function Harness({
  initial,
  hubPrices = HUB_PRICES,
  pricesReady = true,
  onChange,
  detection,
  groupClaimsFor,
  depthFor,
}: HarnessProps) {
  const [sourcing, setSourcing] = useState<MaterialSourcingMap | undefined>(initial);
  const table = useRef<MaterialsTableHandle>(null);
  return (
    <MemoryRouter>
      <button type="button" onClick={() => table.current?.fillAll()}>
        Harness use all
      </button>
      <MaterialsTable
        ref={table}
        groupClaimsFor={groupClaimsFor}
        materials={asRows(materialCostLines(MATERIALS, hubPrices, sourcing))}
        nameFor={nameFor}
        volumeFor={volumeFor}
        sourcing={sourcing}
        pricesReady={pricesReady}
        detection={detection}
        depthFor={depthFor}
        onSourcingChange={(typeID, patch) => {
          onChange?.(typeID, patch);
          setSourcing((current) => applySourcingPatch(current, typeID, patch));
        }}
      />
    </MemoryRouter>
  );
}

function row(name: string): HTMLElement {
  const cell = screen.getByText(name).closest('tr');
  if (!cell) throw new Error(`no row for ${name}`);
  return cell;
}

function openField(name: string): HTMLElement {
  const open = screen.queryByRole('textbox', { name });
  if (open) return open;
  fireEvent.click(valueButton(name));
  return screen.getByRole('textbox', { name });
}
const ownedInput = (material: string) => openField(`Have: ${material}`);
function valueButton(field: string): HTMLElement {
  const action = field
    .replace(/^Have: /, 'Edit Have for ')
    .replace(/^Price for /, 'Edit price for ');
  const escaped = action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return screen.getByRole('button', { name: new RegExp(`^${escaped},`) });
}
const priceInput = (material: string) => openField(`Price for ${material}`);
const revertButton = (material: string) =>
  screen.getByRole('button', { name: `Reset ${material} to the market price` });
const queryRevertButton = (material: string) =>
  screen.queryByRole('button', { name: `Reset ${material} to the market price` });
const valueOf = (input: HTMLElement) => (input as HTMLInputElement).value;

function toBuyOf(material: string): string {
  const cell = row(material).querySelector('[data-label="Buy"]');
  if (!cell) throw new Error(`no To buy cell for ${material}`);
  return cell.textContent ?? '';
}

function expandHave() {
  fireEvent.click(screen.getByRole('button', { name: /^Already have/ }));
}

const useOffer = (material: string) =>
  within(row(material)).getByRole('button', { name: new RegExp(`of the ${material} you own`) });
const queryUseOffer = (material: string) =>
  within(row(material)).queryByRole('button', { name: new RegExp(`of the ${material} you own`) });

async function tooltipOf(trigger: HTMLElement): Promise<HTMLElement> {
  fireEvent.pointerMove(trigger);
  return await screen.findByRole('tooltip');
}

async function setField(input: HTMLElement, value: string) {
  const user = userEvent.setup();
  await user.clear(input);
  if (value !== '') await user.type(input, value);
  await user.tab();
}

describe('MaterialsTable sourcing', () => {
  it('prices every row at the hub with no overrides set', () => {
    render(<Harness />);
    const tritanium = within(row('Tritanium'));
    expect(valueOf(priceInput('Tritanium'))).toBe('5');
    expect(tritanium.getByText('5,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(tritanium.queryByText('Hub')).toBeNull();
    expect(queryRevertButton('Tritanium')).toBeNull();
  });

  it('falls back to placeholder text for every row when prices could not be loaded', () => {
    render(<Harness pricesReady={false} />);
    const tritanium = within(row('Tritanium'));
    expect(tritanium.getByText('No price')).toBeTruthy();
    expect(tritanium.getByText('—')).toBeTruthy();
    expect(valueOf(priceInput('Tritanium'))).toBe('');
  });

  it('keeps showing an override price when prices could not be loaded', () => {
    render(<Harness initial={{ 34: { overridePrice: 7 } }} pricesReady={false} />);
    const tritanium = within(row('Tritanium'));
    expect(valueOf(priceInput('Tritanium'))).toBe('7');
    expect(tritanium.getByText('Override')).toBeTruthy();
    expect(tritanium.getByText('7,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(tritanium.queryByText('No price')).toBeNull();
  });

  it('editing an owned quantity reprices the row and reports the patch', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await setField(ownedInput('Tritanium'), '400');

    expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 400 });
    const tritanium = within(row('Tritanium'));
    expect(tritanium.getByText('3,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(toBuyOf('Tritanium')).toBe('600');
    expect(tritanium.queryByText(/owned \+/)).toBeNull();
    expect(within(row('Pyerite')).getByText('2,000 ISK', { selector: '.sr-only' })).toBeTruthy();
  });

  it('accepts an owned quantity above the required amount and shows no error, the engine clamps it', async () => {
    render(<Harness />);

    await setField(ownedInput('Tritanium'), '5000');

    const tritanium = within(row('Tritanium'));
    expect(toBuyOf('Tritanium')).toBe('—');
    expect(tritanium.getByText('0 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(valueButton('Have: Tritanium')).toHaveTextContent('5,000');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tritanium.queryByText('No price')).toBeNull();
  });

  it('an override price replaces the hub price for the row', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await setField(priceInput('Tritanium'), '7');

    expect(onChange).toHaveBeenCalledWith(34, { overridePrice: 7 });
    const tritanium = within(row('Tritanium'));
    expect(valueOf(priceInput('Tritanium'))).toBe('7');
    expect(tritanium.getByText('7,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(tritanium.getByText('Override')).toBeTruthy();
  });

  it('clearing an override price reverts the row to the market price', async () => {
    const onChange = vi.fn();
    render(<Harness initial={{ 34: { overridePrice: 7 } }} onChange={onChange} />);
    expect(within(row('Tritanium')).getByText('7,000 ISK', { selector: '.sr-only' })).toBeTruthy();

    await setField(priceInput('Tritanium'), '');

    expect(onChange).toHaveBeenCalledWith(34, { overridePrice: undefined });
    const tritanium = within(row('Tritanium'));
    expect(tritanium.getByText('5,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(tritanium.queryByText('Hub')).toBeNull();
  });

  it('distinguishes hub-priced, owned and overridden rows by text, not colour alone', () => {
    render(
      <Harness
        initial={{ 34: { overridePrice: 5 }, 35: { ownedQuantity: 200 } }}
        hubPrices={{ 34: 5, 35: 10 }}
      />
    );

    expect(within(row('Tritanium')).getByText('Override')).toBeTruthy();
    expandHave();
    expect(toBuyOf('Pyerite')).toBe('—');
    expect(within(row('Pyerite')).getByText('0 ISK', { selector: '.sr-only' })).toBeTruthy();
  });

  it('labels a partly-owned unpriced remainder without inventing a total', () => {
    render(<Harness initial={{ 35: { ownedQuantity: 50 } }} hubPrices={{ 34: 5 }} />);

    const pyerite = within(row('Pyerite'));
    expect(pyerite.getByText('No price')).toBeTruthy();
    expect(toBuyOf('Pyerite')).toBe('150');
    expect(pyerite.getByText(String.raw`—`)).toBeTruthy();
  });

  it('is reachable and committable with the keyboard alone', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    const target = valueButton('Have: Tritanium');
    for (let i = 0; i < 12 && document.activeElement !== target; i++) {
      await user.tab();
    }
    expect(document.activeElement).toBe(target);
    await user.keyboard('250');
    await user.tab();
    expect(document.activeElement).toBe(valueButton('Price for Tritanium'));
    expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 250 });
    expect(toBuyOf('Tritanium')).toBe('750');
  });

  it('keeps the in-place contract: Escape discards and Enter saves, both back on the value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await user.click(valueButton('Have: Tritanium'));
    await user.keyboard('42{Escape}');
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(valueButton('Have: Tritanium'));

    await user.keyboard('7{Enter}');
    expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 7 });
    expect(document.activeElement).toBe(valueButton('Have: Tritanium'));
  });

  it('keeps a visible focus ring on both editable inputs', () => {
    render(<Harness />);
    for (const input of [ownedInput('Tritanium'), priceInput('Tritanium')]) {
      expect(input.className).toContain('focus-visible:outline-2');
      expect(input.className).toContain('border');
    }
  });

  it('does not rewrite the record when a field is tabbed through untouched', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={{ 34: { ownedQuantity: 400 } }} onChange={onChange} />);

    await user.tab();
    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('MaterialsTable stacked card', () => {
  it('starts every value at the card gutter below sm and right-aligns it from sm up', () => {
    render(<Harness />);

    expect(valueButton('Have: Tritanium').parentElement).toHaveClass('items-start', 'sm:items-end');
    expect(valueButton('Price for Tritanium').parentElement).toHaveClass(
      'items-start',
      'sm:items-end'
    );
  });

  it('left-aligns the digits inside a sourcing field below sm, so they sit in the value column too', () => {
    render(<Harness />);

    for (const input of [ownedInput('Tritanium'), priceInput('Tritanium')]) {
      expect(input).toHaveClass('text-left', 'sm:text-right');
    }
  });

  it('shows 0 in an empty owned field instead of an unexplained empty box', () => {
    render(<Harness />);

    expect(ownedInput('Tritanium')).toHaveAttribute('placeholder', '0');
    expect(valueOf(ownedInput('Tritanium'))).toBe('');
    expect(priceInput('Tritanium')).not.toHaveAttribute('placeholder');
  });
});

describe('MaterialsTable errand sections', () => {
  it('lists what is left to buy as its own table, headed by its count and subtotal', () => {
    render(<Harness />);

    const heading = screen.getByRole('heading', { name: /^To buy · 2/ });
    expect(
      within(heading.parentElement!).getByText('7,000 ISK', { selector: '.sr-only' })
    ).toBeTruthy();
    const table = screen.getByRole('table', { name: 'Materials: To buy' });
    expect(within(table).getByText('Tritanium')).toBeTruthy();
    expect(within(table).getByText('Pyerite')).toBeTruthy();
  });

  it('reads Need, Have, Buy left to right', () => {
    render(<Harness />);
    const headers = within(screen.getByRole('table', { name: 'Materials: To buy' }))
      .getAllByRole('columnheader')
      .map((th) => th.textContent);
    expect(headers.indexOf('Need')).toBeGreaterThanOrEqual(0);
    expect(headers.indexOf('Need')).toBeLessThan(headers.indexOf('Have'));
    expect(headers.indexOf('Have')).toBeLessThan(headers.indexOf('Buy'));
  });

  it('folds fully owned materials under Already have, naming them while folded', () => {
    render(<Harness initial={{ 35: { ownedQuantity: 200 } }} />);

    const toggle = screen.getByRole('button', { name: /^Already have · 1/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table', { name: 'Materials: Already have' })).toBeNull();
    expect(screen.getByText('Pyerite')).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(screen.getByRole('table', { name: 'Materials: Already have' })).getByText('Pyerite')
    ).toBeTruthy();
  });

  it('starts every material name at the cell edge — no reserved icon slot ahead of it', () => {
    render(<Harness />);
    const link = screen.getByRole('link', { name: 'Tritanium' });
    const cell = link.closest('td')!;
    for (let node: Element = link; node !== cell; node = node.parentElement!) {
      expect(node.previousElementSibling).toBeNull();
    }
  });

  it('marks a number the player typed in the accent, beside its text cue', () => {
    render(<Harness initial={{ 34: { ownedQuantity: 400, overridePrice: 7 } }} />);
    expect(ownedInput('Tritanium')).toHaveClass('text-accent!');
    expect(priceInput('Tritanium')).toHaveClass('text-accent!');
    expect(within(row('Tritanium')).getByText('Override')).toBeTruthy();
    expect(ownedInput('Pyerite')).not.toHaveClass('text-accent!');
  });

  it('keeps a row in place while focus moves on through it, then moves it with an Undo', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await user.click(ownedInput('Tritanium'));
    await user.keyboard('1000');
    await user.tab();
    expect(document.activeElement).toBe(valueButton('Price for Tritanium'));
    expect(toBuyOf('Tritanium')).toBe('—');

    await user.click(document.body);
    expect(screen.getByRole('status')).toHaveTextContent('Tritanium moved to Already have');
    expect(screen.getByRole('button', { name: /^Already have · 1/ })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onChange).toHaveBeenLastCalledWith(34, { ownedQuantity: undefined });
    expect(screen.getByRole('heading', { name: /^To buy · 2/ })).toBeTruthy();
  });
});

describe('MaterialsTable on a phone', () => {
  beforeEach(() => {
    stubViewport(PHONE_QUERY);
  });

  it('shows a zero Have in the dim tone, not the faint decoration token (#3348)', () => {
    render(<Harness initial={{ 34: { ownedQuantity: 0 } }} />);

    const row = screen.getByText('Tritanium').closest('li')!;
    const have = within(row).getByRole('button', { name: /^Edit Have for Tritanium,/ });
    expect(have).toHaveClass('text-text-dim');
    expect(have).not.toHaveClass('text-text-faint');
  });

  it('reads each card as its errand, every number with its own word', () => {
    render(<Harness initial={{ 34: { ownedQuantity: 400 } }} />);

    expect(screen.queryByRole('table')).toBeNull();
    const row = screen.getByText('Tritanium').closest('li')!;
    expect(row).toHaveTextContent('Buy 600');
    expect(row).toHaveTextContent('Need 1,000');
    expect(within(row).queryByRole('textbox', { name: 'Have: Tritanium' })).toBeNull();
    const have = within(row).getByRole('button', { name: /^Edit Have for Tritanium,/ });
    expect(have).toHaveTextContent('400');
    expect(have).toHaveClass('text-accent');
    expect(have.querySelector('svg')).not.toBeNull();

    fireEvent.click(have);
    const field = within(row).getByRole('textbox', { name: 'Have: Tritanium' });
    expect(field).toHaveFocus();
    fireEvent.blur(field);
    expect(within(row).getByRole('button', { name: /^Edit Have for Tritanium,/ })).toBeTruthy();
  });

  it('says nothing to buy on a fully owned card — no Buy 0, no price', () => {
    render(<Harness initial={{ 34: { ownedQuantity: 1000 } }} />);
    expandHave();
    const row = screen.getByText('Tritanium').closest('li')!;
    expect(row).not.toHaveTextContent('Buy');
    expect(within(row).queryByRole('button', { name: /^Edit price for Tritanium,/ })).toBeNull();
  });

  it('keeps the section headings and their subtotals', () => {
    render(<Harness />);
    expect(screen.getByRole('heading', { name: /^To buy · 2/ })).toBeTruthy();
  });

  it('puts the price with what to buy, and Use assets on the line under it', () => {
    const detection: OwnedStockDetection = {
      scopedQuantityFor: (typeID) => (typeID === 34 ? 9000 : 0),
      lowerBound: false,
      incompleteCharacters: [],
      characterNameFor: () => 'Main Pilot',
      corporationNameFor: () => 'Unknown Corp',
      locationLabelFor: () => 'Jita IV - Moon 4',
    };
    render(<Harness detection={detection} />);

    const row = screen.getByText('Tritanium').closest('li')!;
    const offer = within(row).getByRole('button', { name: /^Use assets/ });
    const price = within(row).getByRole('button', { name: /^Edit price for Tritanium,/ });
    const have = within(row).getByRole('button', { name: /^Edit Have for Tritanium,/ });
    const buyLine = price.closest('li > div')!;
    expect(buyLine).toHaveTextContent('Buy');
    expect(buyLine).not.toContainElement(offer);
    expect(offer.closest('li > div:last-child')).not.toContainElement(have);
  });

  it('says Owned on a blueprint the pilot already has, with no strip and no price of 0', () => {
    render(
      <MemoryRouter>
        <MaterialsTable
          materials={[
            {
              typeID: 9841,
              baseQuantity: 1,
              quantity: 1,
              ownedQuantity: 1,
              remainingQuantity: 0,
              unitPrice: 0,
              lineCost: 0,
              unpriced: false,
              acquisitionTier: { me: 10, te: 20 },
              subBuilds: [],
            },
          ]}
          nameFor={nameFor}
          volumeFor={volumeFor}
          sourcing={undefined}
          pricesReady
          onSourcingChange={vi.fn()}
          onOpenAcquisitionPicker={vi.fn()}
        />
      </MemoryRouter>
    );
    const card = screen.getByText('Widget Blueprint').closest('li')!;
    expect(within(card).getByText('Owned')).toBeInTheDocument();
    expect(card.querySelector('.grid')).toBeNull();
    expect(within(card).queryByRole('textbox')).toBeNull();
    expect(
      within(card).getByRole('button', { name: 'Change tier: Widget Blueprint' })
    ).toBeTruthy();
    expect(within(card).getByText('ME 10% / TE 20%')).toBeTruthy();
  });

  it('sorts within each section from its own picker, since a phone has no table header', () => {
    render(<Harness />);
    const names = () =>
      Array.from(document.querySelectorAll('li')).map((li) => li.querySelector('a')?.textContent);
    expect(names()).toEqual(['Tritanium', 'Pyerite']);

    fireEvent.change(screen.getByRole('combobox', { name: 'Sort materials' }), {
      target: { value: 'name' },
    });
    expect(names()).toEqual(['Pyerite', 'Tritanium']);
  });
});

describe('MaterialsTable number mask', () => {
  const BIG_PRICES: HubPrices = { 34: 338600, 35: 6622.35 };

  it('groups the digits at rest, in both sourcing fields', () => {
    render(<Harness hubPrices={BIG_PRICES} initial={{ 34: { ownedQuantity: 1000 } }} />);
    expandHave();

    expect(screen.getByText('338,600')).toBeInTheDocument();
    expect(valueButton('Have: Tritanium')).toHaveTextContent('1,000');
  });

  it("keeps a price's own decimals rather than rounding them away", () => {
    render(<Harness hubPrices={BIG_PRICES} />);

    expect(valueButton('Price for Pyerite')).toHaveTextContent('6,622.35');
  });

  it('swaps the mask for a plain number to type into, and puts it back on the way out', async () => {
    const user = userEvent.setup();
    render(<Harness hubPrices={BIG_PRICES} />);

    await user.click(valueButton('Price for Tritanium'));
    expect(valueOf(priceInput('Tritanium'))).toBe('338600');

    await user.tab();
    expect(valueButton('Price for Tritanium')).toHaveTextContent('338,600');
  });

  it('stores no override for a masked field merely clicked into and left', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness hubPrices={BIG_PRICES} onChange={onChange} />);

    await user.click(priceInput('Tritanium'));
    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(within(row('Tritanium')).queryByText('Hub')).toBeNull();
  });

  it('does not pin a stale price when the market refreshes under a focused field', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Harness hubPrices={BIG_PRICES} onChange={onChange} />);

    await user.click(priceInput('Tritanium'));
    rerender(<Harness hubPrices={{ ...BIG_PRICES, 34: 401000 }} onChange={onChange} />);
    expect(valueOf(priceInput('Tritanium'))).toBe('401000');

    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(valueButton('Price for Tritanium')).toHaveTextContent('401,000');
    expect(within(row('Tritanium')).queryByText('Hub')).toBeNull();
  });

  it('puts the field on the cell edge the PRICE header is aligned to', async () => {
    render(<Harness hubPrices={BIG_PRICES} onChange={vi.fn()} />);

    const cell = valueButton('Price for Tritanium').parentElement;
    expect(cell).toHaveClass('flex-col', 'sm:items-end');
    expect(cell?.firstElementChild).toBe(valueButton('Price for Tritanium'));

    await setField(priceInput('Tritanium'), '7');
    expect(revertButton('Tritanium')).toBeInTheDocument();
    expect(valueButton('Price for Tritanium').parentElement?.firstElementChild).toBe(
      valueButton('Price for Tritanium')
    );
  });

  it('accepts a separator the player types or pastes', async () => {
    const onChange = vi.fn();
    render(<Harness hubPrices={BIG_PRICES} onChange={onChange} />);

    await setField(priceInput('Tritanium'), '1,250,000');

    expect(onChange).toHaveBeenCalledWith(34, { overridePrice: 1250000 });
    expect(valueButton('Price for Tritanium')).toHaveTextContent('1,250,000');
  });
});

describe('MaterialsTable price field', () => {
  it('reverts to the market price from the button, which is only there once a row is overridden', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(queryRevertButton('Tritanium')).toBeNull();

    await setField(priceInput('Tritanium'), '7');
    expect(valueOf(priceInput('Tritanium'))).toBe('7');

    await user.click(revertButton('Tritanium'));

    expect(onChange).toHaveBeenLastCalledWith(34, { overridePrice: undefined });
    const tritanium = within(row('Tritanium'));
    expect(valueOf(priceInput('Tritanium'))).toBe('5');
    expect(tritanium.queryByText('Hub')).toBeNull();
    expect(tritanium.getByText('5,000 ISK', { selector: '.sr-only' })).toBeTruthy();
    expect(queryRevertButton('Tritanium')).toBeNull();
  });

  it('leaves the other rows alone when one is reverted', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ 34: { overridePrice: 7 }, 35: { overridePrice: 12 } }} />);

    await user.click(revertButton('Tritanium'));

    expect(valueOf(priceInput('Pyerite'))).toBe('12');
    expect(within(row('Pyerite')).getByText('Override')).toBeTruthy();
  });

  it('stores no override for a row merely tabbed across, so it keeps tracking the market', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await user.tab();
    await user.tab();
    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(within(row('Tritanium')).queryByText('Hub')).toBeNull();
    expect(queryRevertButton('Tritanium')).toBeNull();
  });
});

const MENU_MATERIALS: readonly EffectiveMaterial[] = [
  { typeID: 34, baseQuantity: 100, quantity: 100 },
  { typeID: 9840, baseQuantity: 10, quantity: 10 },
];
const MENU_LINES: readonly MaterialTableRow[] = asRows(
  materialCostLines(MENU_MATERIALS, { 34: 10 })
);

function renderTable(props: Partial<React.ComponentProps<typeof MaterialsTable>> = {}) {
  return render(
    <MemoryRouter>
      <MaterialsTable
        materials={MENU_LINES}
        nameFor={nameFor}
        volumeFor={volumeFor}
        sourcing={undefined}
        pricesReady
        onSourcingChange={vi.fn()}
        {...props}
      />
    </MemoryRouter>
  );
}

describe('MaterialsTable', () => {
  it('renders a row per material with quantity, unit price and line total', () => {
    renderTable();
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Tritanium')).toBeInTheDocument();
    expect(rows[0].querySelector('[data-label="Need"]')).toHaveTextContent('100');
    expect(within(rows[1]).getByText('Mechanical Parts')).toBeInTheDocument();
  });

  it('links the material name to its Show info', () => {
    renderTable();
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByRole('link', { name: 'Tritanium' })).toBeInTheDocument();
  });

  it('flags a material with no hub price rather than showing a bogus total', () => {
    renderTable();
    const row = screen.getByText('Mechanical Parts').closest('tr');
    expect(within(row!).getByText('No price')).toBeInTheDocument();
  });

  it('shows a row’s own volume (quantity x per-unit volume)', () => {
    renderTable();
    const row = screen.getByText('Tritanium').closest('tr');
    expect(within(row!).getByText('1 m³')).toBeInTheDocument();
  });

  it('renders unknown rather than a bogus figure when the type has no resolvable volume', () => {
    renderTable({
      materials: asRows(materialCostLines(MENU_MATERIALS, { 34: 10 })),
      volumeFor: () => null,
    });
    const row = screen.getByText('Tritanium').closest('tr');
    expect(within(row!).getByText('—')).toBeInTheDocument();
  });

  it('has no row menu and no More-actions button (the per-line text action is the row’s action)', () => {
    renderTable();
    const row = screen.getByText('Tritanium').closest('tr');
    expect(row).not.toHaveAttribute('tabindex');
    fireEvent.contextMenu(row!);
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
  });
});

describe('MaterialsTable detected owned stock (issue #181)', () => {
  const CHARACTER_NAMES: Record<number, string> = { 91: 'Main Pilot', 92: 'Alt Pilot' };
  const LOCATION_NAMES: Record<number, string> = {
    60003760: 'Jita IV - Moon 4',
    60008494: 'Amarr',
  };

  function placement(
    characterId: number,
    locationId: number,
    quantity: number
  ): OwnedStockPlacement {
    return { characterId, locationId, locationType: 'station', quantity };
  }

  function detectionOf(
    stock: Record<number, { quantity: number; placements?: OwnedStockPlacement[] }>,
    overrides: Partial<OwnedStockDetection> = {}
  ): OwnedStockDetection {
    return {
      scopedQuantityFor: (typeID) => stock[typeID]?.quantity ?? 0,
      lowerBound: false,
      incompleteCharacters: [],
      characterNameFor: (characterId) => CHARACTER_NAMES[characterId] ?? 'Unknown',
      corporationNameFor: () => 'Unknown Corp',
      locationLabelFor: (p) => LOCATION_NAMES[p.locationId] ?? `Station #${p.locationId}`,
      ...overrides,
    };
  }

  const TRIT_STOCK = {
    34: {
      quantity: 9000,
      placements: [placement(91, 60003760, 6000), placement(92, 60008494, 3000)],
    },
  };

  it('offers the detected stock under the Owned input, and nothing for a material without any', async () => {
    render(<Harness detection={detectionOf(TRIT_STOCK)} />);

    const offer = useOffer('Tritanium');
    expect(offer).toHaveTextContent(/^Use assets$/);
    expect(offer).toHaveAccessibleName(/^Use assets: 1,000 of the Tritanium you own/);
    expect(await tooltipOf(offer)).toHaveTextContent('You own 9,000');
    expect(
      within(row('Pyerite')).queryByRole('button', { name: /you own/ })
    ).not.toBeInTheDocument();
  });

  it('persists nothing by merely rendering a detection', () => {
    const onChange = vi.fn();
    render(<Harness detection={detectionOf(TRIT_STOCK)} onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('writes min(detected, required) — the same value typing it would store', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness detection={detectionOf(TRIT_STOCK)} onChange={onChange} />);

    await user.click(useOffer('Tritanium'));

    expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 1000 });
    expect(valueButton('Have: Tritanium')).toHaveTextContent('1,000');
  });

  it('drops the use action once the row already holds the clamped suggestion', () => {
    render(
      <Harness initial={{ 34: { ownedQuantity: 1000 } }} detection={detectionOf(TRIT_STOCK)} />
    );
    expandHave();

    expect(queryUseOffer('Tritanium')).not.toBeInTheDocument();
  });

  it('names the total on the offer, and nothing about where it sits', async () => {
    render(<Harness detection={detectionOf(TRIT_STOCK)} />);

    const bubble = await tooltipOf(useOffer('Tritanium'));
    expect(bubble).toHaveTextContent('You own 9,000');
    expect(bubble).not.toHaveTextContent('Main Pilot');
    expect(bubble).not.toHaveTextContent('Jita IV - Moon 4');
  });

  it('marks an incomplete detection as a lower bound rather than an exact count', async () => {
    render(
      <Harness
        detection={detectionOf(TRIT_STOCK, {
          lowerBound: true,
          incompleteCharacters: ['Alt Pilot', 'No Scope Pilot'],
        })}
      />
    );

    expect(await tooltipOf(useOffer('Tritanium'))).toHaveTextContent('You own ≥ 9,000');
  });

  it('scopes both the offer and its total to the selected locations (#454)', async () => {
    render(
      <Harness
        detection={detectionOf(TRIT_STOCK, {
          scopedQuantityFor: (typeID) => (typeID === 34 ? 6000 : 0),
        })}
      />
    );

    expect(await tooltipOf(useOffer('Tritanium'))).toHaveTextContent('You own 6,000');
    expect(useOffer('Tritanium')).toHaveAccessibleName(/^Use assets: 1,000 of the Tritanium/);
  });

  it('offers nothing when a material’s stock all sits outside the selected scope (#454)', () => {
    render(<Harness detection={detectionOf(TRIT_STOCK, { scopedQuantityFor: () => 0 })} />);

    expect(queryUseOffer('Tritanium')).not.toBeInTheDocument();
  });

  describe('inside a Build Group (issue #3992)', () => {
    const claimsOf =
      (claims: Partial<GroupStockClaims>) =>
      (typeID: number): GroupStockClaims | null =>
        typeID === 34
          ? {
              ahead: [{ planId: 'a', name: 'Plan A', quantity: 8600 }],
              free: 400,
              overClaim: 0,
              ...claims,
            }
          : null;

    it('names the sibling claim and offers only the free remainder', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <Harness
          detection={detectionOf(TRIT_STOCK)}
          groupClaimsFor={claimsOf({})}
          onChange={onChange}
        />
      );

      const offer = useOffer('Tritanium');
      expect(within(row('Tritanium')).getByText('8,600 in Plan A')).toBeInTheDocument();
      expect(offer).toHaveTextContent(/^Use 400$/);
      expect(offer).toHaveAccessibleName(/^Use assets: 400 of the Tritanium you own/);
      expect(await tooltipOf(offer)).toHaveTextContent('You own 9,000 · 8,600 in Plan A');

      await user.click(offer);
      expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 400 });
    });

    it('caps Use all at the free remainder too', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <Harness
          detection={detectionOf(TRIT_STOCK)}
          groupClaimsFor={claimsOf({})}
          onChange={onChange}
        />
      );

      await user.click(screen.getByRole('button', { name: 'Harness use all' }));
      expect(onChange).toHaveBeenCalledWith(34, { ownedQuantity: 400 });
    });

    it('sums several claims ahead into one clause', () => {
      render(
        <Harness
          detection={detectionOf(TRIT_STOCK)}
          groupClaimsFor={claimsOf({
            ahead: [
              { planId: 'a', name: 'Plan A', quantity: 5000 },
              { planId: 'b', name: 'Plan B', quantity: 3600 },
            ],
          })}
        />
      );

      expect(within(row('Tritanium')).getByText('8,600 in 2 group plans')).toBeInTheDocument();
    });

    it('warns on a row whose Have the group over-claims, with no offer left', () => {
      render(
        <Harness
          initial={{ 34: { ownedQuantity: 1000 } }}
          detection={detectionOf(TRIT_STOCK)}
          groupClaimsFor={claimsOf({ free: 1000, overClaim: 600 })}
        />
      );
      expandHave();

      expect(queryUseOffer('Tritanium')).not.toBeInTheDocument();
      expect(
        within(row('Tritanium')).getByText('Group plans claim 600 more than you own')
      ).toBeInTheDocument();
    });

    it('does not warn on a lower-bound count, which may only be short', () => {
      render(
        <Harness
          initial={{ 34: { ownedQuantity: 1000 } }}
          detection={detectionOf(TRIT_STOCK, { lowerBound: true })}
          groupClaimsFor={claimsOf({ free: 1000, overClaim: 600 })}
        />
      );
      expandHave();

      expect(screen.queryByText(/more than you own/)).not.toBeInTheDocument();
    });
  });
});

describe('MaterialsTable make-or-buy marker', () => {
  const buildIt: MakeOrBuy = {
    method: 'manufacturing',
    verdict: 'build',
    makeUnitPrice: 42.96,
    buyUnitPrice: 50,
    savings: 70.4,
    me: 0,
    blueprintCost: 0,
  };

  function advise(advice: MakeOrBuy, typeID = 9840) {
    return { makeOrBuy: new Map([[typeID, advice]]) };
  }

  it('marks a material worth building, spelling out both prices', () => {
    renderTable(advise(buildIt));
    const marker = within(row('Mechanical Parts')).getByRole('img');
    expect(marker).toHaveAccessibleName(/^Suggestion: Build It\. Build 42\.96\/u at ME 0%/);
    expect(marker).toHaveAccessibleName(/Buy 50\.00\/u/);
    expect(marker).toHaveAccessibleName(/Saves 70 on 10/);
  });

  it('marks a material worth buying with a different glyph, not a different colour', () => {
    const buy = renderTable(advise({ ...buildIt, verdict: 'buy', makeUnitPrice: 60 }));
    expect(within(row('Mechanical Parts')).getByRole('img')).toHaveAccessibleName(
      /^Suggestion: Buy It\. Build 60\.00\/u at ME 0% . Buy 50\.00\/u/
    );
    const build = renderTable(advise(buildIt));
    const glyph = (c: HTMLElement) => c.querySelector('[role="img"] svg')?.innerHTML;
    expect(glyph(buy.container)).toBeTruthy();
    expect(glyph(buy.container)).not.toEqual(glyph(build.container));
  });

  it('names planetary industry rather than manufacturing for a schematic', () => {
    renderTable(advise({ ...buildIt, method: 'planetary', me: null }));
    expect(within(row('Mechanical Parts')).getByRole('img')).toHaveAccessibleName(
      /^Suggestion: Build It\. PI inputs 42\.96\/u/
    );
  });

  it('gives a planetary build its own glyph, distinct from a manufacturing one', () => {
    const planetary = renderTable(advise({ ...buildIt, method: 'planetary', me: null }));
    const manufacturing = renderTable(advise(buildIt));
    const glyph = (c: HTMLElement) => c.querySelector('[role="img"] svg')?.innerHTML;
    expect(glyph(planetary.container)).toBeTruthy();
    expect(glyph(planetary.container)).not.toEqual(glyph(manufacturing.container));
  });

  it('names reacting rather than manufacturing for a reaction formula (issue #460)', () => {
    renderTable(advise({ ...buildIt, method: 'reaction', me: null }));
    expect(within(row('Mechanical Parts')).getByRole('img')).toHaveAccessibleName(
      /^Suggestion: Build It\. React 42\.96\/u at an unfitted Athanor/
    );
  });

  it('gives a reaction build its own glyph, distinct from manufacturing and planetary', () => {
    const reaction = renderTable(advise({ ...buildIt, method: 'reaction', me: null }));
    const planetary = renderTable(advise({ ...buildIt, method: 'planetary', me: null }));
    const manufacturing = renderTable(advise(buildIt));
    const glyph = (c: HTMLElement) => c.querySelector('[role="img"] svg')?.innerHTML;
    expect(glyph(reaction.container)).toBeTruthy();
    expect(glyph(reaction.container)).not.toEqual(glyph(manufacturing.container));
    expect(glyph(reaction.container)).not.toEqual(glyph(planetary.container));
  });

  it('leaves a material with no verdict unmarked', () => {
    renderTable(advise(buildIt));
    expect(within(row('Tritanium')).queryByRole('img')).toBeNull();
  });

  it('renders no marker at all when the caller passes no verdicts', () => {
    renderTable();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('drops the savings clause from a fully owned row — nothing is riding on it', () => {
    renderTable({
      materials: asRows(
        materialCostLines(MENU_MATERIALS, { 34: 10 }, { 9840: { ownedQuantity: 10 } })
      ),
      ...advise({ ...buildIt, savings: 0 }),
    });
    expandHave();
    expect(within(row('Mechanical Parts')).getByRole('img')).not.toHaveAccessibleName(/Saves/);
  });

  it('reveals the house Tooltip bubble on hover, not a bare browser title', async () => {
    renderTable(advise(buildIt));
    const marker = within(row('Mechanical Parts')).getByRole('img');
    expect(marker).not.toHaveAttribute('title');
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.pointerMove(marker);

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(/Build 42\.96\/u at ME 0%/);
    expect(marker).toHaveAttribute('aria-describedby', tooltip.id);
  });

  it('never takes a tab stop on a material nothing here can produce — a marker has nothing to click', async () => {
    const user = userEvent.setup();
    renderTable(advise(buildIt));
    const marker = within(row('Mechanical Parts')).getByRole('img');
    expect(marker).not.toHaveAttribute('tabindex');

    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(document.activeElement).not.toBe(marker);
    }
  });
});

describe('MaterialsTable build-here control', () => {
  const PARTS_BLUEPRINT = {
    name: 'Mechanical Parts Blueprint',
    time: 1800,
    materials: [{ typeID: 35, quantity: 5 }],
    products: [{ typeID: 9840, quantity: 4 }],
  };

  const RESOLVE_CTX = {
    facility: FACILITY_PRESETS.npcStation,
    rigFit: ['none', 'none', 'none'] as const,
    security: 'highsec' as const,
    systemCostIndex: 0.05,
    adjustedPrices: {},
    modifiers: NO_CHARACTER_MODIFIERS,
  };

  function buildParts(line: MaterialTableRow): MaterialTableRow {
    const { subBuild, ...resolved } = resolveMaterial(
      { typeID: line.typeID, baseQuantity: line.baseQuantity, quantity: line.quantity },
      {
        buildHere: new Set([9840]),
        recipeFor: (typeID) =>
          typeID === 9840 ? { method: 'manufacturing', blueprint: PARTS_BLUEPRINT, me: 0 } : null,
        materialPrices: { 35: 10 },
        sourcing: undefined,
        ctx: RESOLVE_CTX,
      }
    );
    return { ...resolved, subBuilds: subBuild ? [subBuild] : [] };
  }

  const buildable = (typeID: number) => typeID === 9840;

  const building = () => MENU_LINES.map((line) => (line.typeID === 9840 ? buildParts(line) : line));

  it('offers the control only on a material something can produce', () => {
    renderTable({ canBuildHere: buildable, onToggleBuildHere: vi.fn() });

    expect(
      within(row('Mechanical Parts')).getByRole('button', {
        name: 'Build instead: Mechanical Parts',
      })
    ).toBeInTheDocument();
    expect(within(row('Tritanium')).queryByRole('button', { name: /Build/ })).toBeNull();
  });

  it('is a real tab stop — the marker slot is the control here, not just a status glyph', async () => {
    const user = userEvent.setup();
    renderTable({ canBuildHere: buildable, onToggleBuildHere: vi.fn() });
    const control = within(row('Mechanical Parts')).getByRole('button', {
      name: 'Build instead: Mechanical Parts',
    });

    let reached = false;
    for (let i = 0; i < 14 && !reached; i++) {
      await user.tab();
      reached = document.activeElement === control;
    }
    expect(reached).toBe(true);
  });

  it('shows no control at all when the caller cannot look recipes up', () => {
    renderTable();

    expect(screen.queryByRole('button', { name: /^Build instead/ })).toBeNull();
  });

  it('reports which material was switched', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderTable({ canBuildHere: buildable, onToggleBuildHere: onToggle });

    await user.click(screen.getByRole('button', { name: 'Build instead: Mechanical Parts' }));

    expect(onToggle).toHaveBeenCalledWith(9840);
  });

  it('offers the way back once a material is being built', () => {
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: vi.fn() });

    expect(
      screen.getByRole('button', { name: 'Buy instead: Mechanical Parts' })
    ).toBeInTheDocument();
  });

  it('says in green what a build saves, on the row and in the Building heading', () => {
    const cheaper: MakeOrBuy = {
      method: 'manufacturing',
      verdict: 'build',
      makeUnitPrice: 40,
      buyUnitPrice: 50,
      savings: 100,
      me: 0,
      blueprintCost: 0,
    };
    renderTable({
      materials: building(),
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
      makeOrBuy: new Map([[9840, cheaper]]),
    });
    expect(within(row('Mechanical Parts')).getByText('saves 100 ISK vs buying')).toHaveClass(
      'text-success'
    );
    const heading = screen.getByRole('heading', { name: /^Building · 1/ });
    expect(within(heading.parentElement!).getByText('saves 100 ISK')).toHaveClass('text-success');
  });

  it('offers one link on the To buy heading to build every cheaper part at once', () => {
    const cheaper = (savings: number): MakeOrBuy => ({
      method: 'manufacturing',
      verdict: 'build',
      makeUnitPrice: 1,
      buyUnitPrice: 2,
      savings,
      me: 0,
      blueprintCost: 0,
    });
    const onBuildAll = vi.fn();
    renderTable({
      canBuildHere: () => true,
      onToggleBuildHere: vi.fn(),
      onBuildAll,
      makeOrBuy: new Map([
        [34, cheaper(2_000_000)],
        [9840, cheaper(2_500_000)],
      ]),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Build 2 cheaper parts · save 4.5M' }));
    expect(onBuildAll).toHaveBeenCalledWith([34, 9840]);
  });

  it('closes the swap toast when Build all runs, so its Undo cannot replay over the larger change', async () => {
    const user = userEvent.setup();
    const cheaper = (savings: number): MakeOrBuy => ({
      method: 'manufacturing',
      verdict: 'build',
      makeUnitPrice: 1,
      buyUnitPrice: 2,
      savings,
      me: 0,
      blueprintCost: 0,
    });
    renderTable({
      canBuildHere: () => true,
      onToggleBuildHere: vi.fn(),
      onBuildAll: vi.fn(),
      makeOrBuy: new Map([
        [34, cheaper(2_000_000)],
        [9840, cheaper(2_500_000)],
      ]),
    });
    await user.click(screen.getByRole('button', { name: 'Build instead: Mechanical Parts' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Build 2 cheaper parts · save 4.5M' }));

    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('leaves a single cheaper part to its own Build instead', () => {
    renderTable({
      canBuildHere: () => true,
      onToggleBuildHere: vi.fn(),
      onBuildAll: vi.fn(),
      makeOrBuy: new Map([
        [
          9840,
          {
            method: 'manufacturing',
            verdict: 'build',
            makeUnitPrice: 1,
            buyUnitPrice: 2,
            savings: 100,
            me: 0,
            blueprintCost: 0,
          },
        ],
      ]),
    });
    expect(screen.queryByRole('button', { name: /cheaper parts/ })).not.toBeInTheDocument();
  });

  it('says what the owned materials would sell for on the folded owned heading', () => {
    renderTable({
      materials: asRows(
        materialCostLines(MENU_MATERIALS, { 34: 10 }, { 34: { ownedQuantity: 100 } })
      ),
      ownedSellNet: 925,
    });
    expect(screen.getByText('resale 925 after fees')).toBeInTheDocument();
  });

  it('shows what a fully owned row would sell for in its Total cell', () => {
    renderTable({
      materials: asRows(
        materialCostLines(MENU_MATERIALS, { 34: 10 }, { 34: { ownedQuantity: 100 } })
      ),
      sellValueFor: (typeID) => (typeID === 34 ? 925 : undefined),
    });
    fireEvent.click(screen.getByRole('button', { name: /^Already have/ }));
    expect(screen.getByText('resale 925')).toBeInTheDocument();
  });

  it('turns Build instead green, with what it saves, only when building is cheaper', () => {
    const cheaper: MakeOrBuy = {
      method: 'manufacturing',
      verdict: 'build',
      makeUnitPrice: 40,
      buyUnitPrice: 50,
      savings: 100,
      me: 0,
      blueprintCost: 0,
    };
    renderTable({
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
      makeOrBuy: new Map([[9840, cheaper]]),
    });
    const green = within(row('Mechanical Parts')).getByRole('button', {
      name: 'Build instead: Mechanical Parts',
    });
    expect(green).toHaveClass('text-success');
    expect(within(row('Mechanical Parts')).getByText('saves 100 ISK')).toBeInTheDocument();
  });

  it('keeps Build instead quiet without a build verdict, and Buy instead quiet always', () => {
    renderTable({ canBuildHere: buildable, onToggleBuildHere: vi.fn() });
    const quiet = within(row('Mechanical Parts')).getByRole('button', {
      name: 'Build instead: Mechanical Parts',
    });
    expect(quiet).toHaveClass('text-text-dim');
    expect(within(row('Mechanical Parts')).queryByText(/^saves/)).toBeNull();

    const buildingRow = renderTable({
      materials: building(),
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
    });
    const cartControl = within(
      within(buildingRow.container).getByText('Mechanical Parts').closest('tr')!
    ).getByRole('button', { name: 'Buy instead: Mechanical Parts' });
    expect(cartControl).toHaveClass('text-text-dim');
  });

  it('files a material being built under Building, and confirms the switch with an Undo', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: onToggle });

    expect(
      within(screen.getByRole('table', { name: 'Materials: Building' })).getByText(
        'Mechanical Parts'
      )
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Buy instead: Mechanical Parts' }));
    expect(onToggle).toHaveBeenCalledWith(9840);
    expect(screen.getByRole('status')).toHaveTextContent('Mechanical Parts moved to To buy');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onToggle).toHaveBeenCalledTimes(2);
    expect(onToggle).toHaveBeenLastCalledWith(9840, true);
  });

  it('carries the make-or-buy price rationale into the toggle’s tooltip, keeping the accessible name to the short action', async () => {
    const advice: MakeOrBuy = {
      method: 'manufacturing',
      verdict: 'build',
      makeUnitPrice: 42.96,
      buyUnitPrice: 50,
      savings: 70.4,
      me: 0,
      blueprintCost: 0,
    };
    renderTable({
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
      makeOrBuy: new Map([[9840, advice]]),
    });

    const control = within(row('Mechanical Parts')).getByRole('button', {
      name: 'Build instead: Mechanical Parts',
    });

    fireEvent.pointerMove(control);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(/Build 42\.96\/u at ME 0%/);
    expect(tooltip).toHaveTextContent(/Saves 70 on 10/);
  });

  it('names the blueprint purchase a buy verdict’s build price includes', async () => {
    const advice: MakeOrBuy = {
      method: 'manufacturing',
      verdict: 'buy',
      makeUnitPrice: 700_000,
      buyUnitPrice: 50,
      savings: 6_999_500,
      me: 0,
      blueprintCost: 7_000_000,
    };
    renderTable({
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
      makeOrBuy: new Map([[9840, advice]]),
    });
    const control = within(row('Mechanical Parts')).getByRole('button', {
      name: 'Build instead: Mechanical Parts',
    });
    fireEvent.pointerMove(control);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(/Suggestion: Buy It/);
    expect(tooltip).toHaveTextContent(/incl\. 7,000,000 to buy the blueprint/);
  });

  it('replaces a built material’s price with what the job costs a unit', () => {
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: vi.fn() });
    const built = row('Mechanical Parts');

    expect(within(built).getByText('3 runs')).toBeInTheDocument();
    expect(within(built).queryByText(/per run/)).not.toBeInTheDocument();
    expect(within(built).queryByText(/spare/)).not.toBeInTheDocument();
    expect(within(built).queryByLabelText(/^Price for/)).toBeNull();
  });

  it('puts runs alone, never a purchase total, in a built row’s line total', () => {
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: vi.fn() });
    const built = within(row('Mechanical Parts'));

    expect(built.getByText('3 runs')).toBeInTheDocument();
    expect(built.queryByText(/in fees/)).toBeNull();
  });

  it('shows no volume figure for a built row — its own inputs already carry that volume', () => {
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: vi.fn() });
    const built = within(row('Mechanical Parts'));

    expect(built.queryByText('4 m³')).toBeNull();
  });

  it('offers the build control on every row — nothing is indented as a sub-input', () => {
    const rows = [
      ...MENU_LINES,
      ...asRows(materialCostLines([{ typeID: 35, baseQuantity: 15, quantity: 15 }], {})),
    ];
    renderTable({ materials: rows, canBuildHere: () => true, onToggleBuildHere: vi.fn() });

    expect(screen.getAllByRole('button', { name: /^Build instead: / })).toHaveLength(3);
    const pyeriteControl = within(row('Pyerite')).getByRole('button', {
      name: 'Build instead: Pyerite',
    });
    expect(pyeriteControl.closest('span')?.style.paddingLeft).toBe('');
    expect(screen.queryByText(/input to a material being built here/)).toBeNull();
  });

  it('links a built row to its recipe, and only a built row', () => {
    const onShowRecipe = vi.fn();
    renderTable({
      materials: building(),
      canBuildHere: buildable,
      onToggleBuildHere: vi.fn(),
      onShowRecipe,
    });

    expect(within(row('Tritanium')).queryByRole('button', { name: /^Recipe/ })).toBeNull();
    fireEvent.click(
      within(row('Mechanical Parts')).getByRole('button', { name: 'Recipe: Mechanical Parts' })
    );
    expect(onShowRecipe).toHaveBeenCalledWith(9840);
  });

  it('drops the link when the caller has no recipe modal to open', () => {
    renderTable({ materials: building(), canBuildHere: buildable, onToggleBuildHere: vi.fn() });

    expect(screen.queryByRole('button', { name: /^Recipe/ })).toBeNull();
  });
});

describe('Blueprint Acquisition row (issue #838)', () => {
  const BLUEPRINT_TYPE_ID = 9841;

  function acquisitionRow(remainingQuantity: 0 | 1): MaterialTableRow {
    return {
      typeID: BLUEPRINT_TYPE_ID,
      baseQuantity: 1,
      quantity: 1,
      ownedQuantity: 1 - remainingQuantity,
      remainingQuantity,
      unitPrice: remainingQuantity === 0 ? 0 : 500,
      lineCost: remainingQuantity === 0 ? 0 : 500,
      unpriced: false,
      acquisitionTier: { me: 8, te: 16 },
      subBuilds: [],
    };
  }

  it('files the row under Blueprint, with Change tier in place of a build/buy toggle', () => {
    const onOpenAcquisitionPicker = vi.fn();
    renderTable({ materials: [acquisitionRow(1)], onOpenAcquisitionPicker });

    expect(
      within(screen.getByRole('table', { name: 'Materials: Blueprint' })).getByText(
        'Widget Blueprint'
      )
    ).toBeInTheDocument();
    expect(
      within(row('Widget Blueprint')).queryByRole('button', { name: /instead/ })
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(row('Widget Blueprint')).getByRole('button', { name: 'Change tier: Widget Blueprint' })
    );
    expect(onOpenAcquisitionPicker).toHaveBeenCalledWith(BLUEPRINT_TYPE_ID);
  });

  it('never renders an editable owned-quantity field for this row — nothing reads it', () => {
    renderTable({ materials: [acquisitionRow(1)] });

    expect(
      screen.queryByRole('textbox', { name: `Have: Widget Blueprint` })
    ).not.toBeInTheDocument();
  });

  it('reflects owned as static text when the resolved tier is fully owned', () => {
    renderTable({ materials: [acquisitionRow(0)] });

    expect(within(row('Widget Blueprint')).getByText('Owned')).toBeInTheDocument();
  });

  it('shows nothing in the owned column when the tier still needs buying', () => {
    renderTable({ materials: [acquisitionRow(1)] });

    expect(within(row('Widget Blueprint')).queryByText('Owned')).not.toBeInTheDocument();
  });

  it('the price field still works — the real escape hatch for an unowned tier', async () => {
    const onChange = vi.fn();
    renderTable({ materials: [acquisitionRow(1)], onSourcingChange: onChange });

    const input = priceInput('Widget Blueprint');
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith(BLUEPRINT_TYPE_ID, { overridePrice: 42 });
  });
});

describe('MaterialsTable Blueprint Acquisition picker trigger (issue #839)', () => {
  const acquisitionRow: readonly MaterialTableRow[] = asRows(
    materialCostLines(MATERIALS, HUB_PRICES)
  ).map((row, i) => (i === 0 ? { ...row, acquisitionTier: { me: 8, te: 16 } } : row));

  it('puts the picker trigger — Change tier — in the name cell when the caller supplied a handler', () => {
    renderTable({ materials: acquisitionRow, onOpenAcquisitionPicker: vi.fn() });

    expect(screen.getByText('ME 8% / TE 16%')).toBeInTheDocument();
    const nameSlot = within(row('Tritanium')).getAllByRole('cell')[0];
    expect(within(nameSlot).getByRole('button', { name: 'Change tier: Tritanium' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Change tier/ })).toHaveLength(1);
  });

  it('offers "Find blueprint" in place of "No price" on an unpriced blueprint row', () => {
    const onOpenAcquisitionPicker = vi.fn();
    const unpricedRow = acquisitionRow.map((r, i) =>
      i === 0 ? { ...r, unitPrice: null, unpriced: true } : r
    );
    renderTable({ materials: unpricedRow, onOpenAcquisitionPicker });

    const tritanium = within(row('Tritanium'));
    expect(tritanium.queryByText('No price')).toBeNull();
    fireEvent.click(tritanium.getByRole('button', { name: 'Find blueprint: Tritanium' }));

    expect(onOpenAcquisitionPicker).toHaveBeenCalledWith(34);
  });

  it('calls the handler with the row typeID when clicked', () => {
    const onOpenAcquisitionPicker = vi.fn();
    renderTable({ materials: acquisitionRow, onOpenAcquisitionPicker });

    fireEvent.click(screen.getByRole('button', { name: 'Change tier: Tritanium' }));

    expect(onOpenAcquisitionPicker).toHaveBeenCalledWith(34);
  });

  it('keeps "No price" while prices are still loading — nothing to go find yet', () => {
    const unpricedRow = acquisitionRow.map((r, i) =>
      i === 0 ? { ...r, unitPrice: null, unpriced: true } : r
    );
    renderTable({ materials: unpricedRow, onOpenAcquisitionPicker: vi.fn(), pricesReady: false });

    const tritanium = within(row('Tritanium'));
    expect(tritanium.queryByRole('button', { name: /Find blueprint/ })).toBeNull();
    expect(tritanium.getByText('No price')).toBeTruthy();
  });

  it('drops the trigger when the caller has no picker to open', () => {
    renderTable({ materials: acquisitionRow });

    expect(screen.getByText('ME 8% / TE 16%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose blueprint tier' })).toBeNull();
  });
});

describe('MaterialsTable skill-gate marker (issue #1015)', () => {
  const GATED: SkillGateVerdict = {
    gated: true,
    shortfall: [{ typeID: 3380, haveLevel: 2, needLevel: 5 }],
    bestCharacterId: 7,
  };
  const characterNameFor = (id: number) => (id === 7 ? 'Vex Kado' : `#${id}`);

  function building(): MaterialTableRow[] {
    const partsBlueprint = {
      name: 'Mechanical Parts Blueprint',
      time: 1800,
      materials: [{ typeID: 35, quantity: 5 }],
      products: [{ typeID: 9840, quantity: 4 }],
    };
    return MENU_LINES.map((line) => {
      if (line.typeID !== 9840) return line;
      const { subBuild, ...resolved } = resolveMaterial(
        { typeID: line.typeID, baseQuantity: line.baseQuantity, quantity: line.quantity },
        {
          buildHere: new Set([9840]),
          recipeFor: (typeID) =>
            typeID === 9840 ? { method: 'manufacturing', blueprint: partsBlueprint, me: 0 } : null,
          materialPrices: { 35: 10 },
          sourcing: undefined,
          ctx: {
            facility: FACILITY_PRESETS.npcStation,
            rigFit: ['none', 'none', 'none'] as const,
            security: 'highsec' as const,
            systemCostIndex: 0.05,
            adjustedPrices: {},
            modifiers: NO_CHARACTER_MODIFIERS,
          },
        }
      );
      return { ...resolved, subBuilds: subBuild ? [subBuild] : [] };
    });
  }

  it('marks a sub-build row no character on the account can install', () => {
    renderTable({
      materials: building(),
      skillGates: new Map([[9840, GATED]]),
      characterNameFor,
    });

    expect(within(row('Mechanical Parts')).getByText('Industry V')).toBeInTheDocument();
  });

  it('puts a text-free lock on the Build instead line of a gated bought row, not beside its name', () => {
    renderTable({
      materials: MENU_LINES,
      skillGates: new Map([[9840, GATED]]),
      canBuildHere: () => true,
      onToggleBuildHere: vi.fn(),
      characterNameFor,
    });

    const parts = within(row('Mechanical Parts'));
    expect(parts.queryByText('Industry V')).toBeNull();
    const lock = parts.getByRole('button', { name: /Industry V/ });
    expect(lock).toHaveTextContent('');
    expect(lock.compareDocumentPosition(parts.getByText('Build instead'))).toBe(
      Node.DOCUMENT_POSITION_PRECEDING
    );
  });

  it('leaves a bought row with no lock when its blueprint is not gated', () => {
    renderTable({
      materials: MENU_LINES,
      skillGates: new Map([[9840, { gated: false }]]),
      canBuildHere: () => true,
      onToggleBuildHere: vi.fn(),
      characterNameFor,
    });

    expect(
      within(row('Mechanical Parts')).queryByRole('button', { name: /Industry V/ })
    ).toBeNull();
  });

  it('shows no marker at all when the caller passed no skill-gate data', () => {
    renderTable({ materials: building() });

    expect(within(row('Mechanical Parts')).queryByText('Industry V')).toBeNull();
  });

  it('shows no marker for a not-gated verdict — no positive state to draw', () => {
    renderTable({
      materials: building(),
      skillGates: new Map([[9840, { gated: false }]]),
      characterNameFor,
    });

    expect(within(row('Mechanical Parts')).queryByText('Industry V')).toBeNull();
  });
});

describe('MaterialsTable Depth Prices (issue #3993)', () => {
  const walk: DepthPrice = {
    best: 4.12,
    avg: 4.31,
    need: 2_000_000,
    filled: 2_000_000,
    listed: 120_000_000,
    covered: true,
    levels: [],
  };

  it("shows a walked row's lowest sell beside the average it is costed at", () => {
    render(<Harness depthFor={(typeID) => (typeID === 34 ? walk : undefined)} />);
    expect(within(row('Tritanium')).getByText('4.12 best · 4.31 avg for 2M')).toBeTruthy();
    expect(within(row('Pyerite')).queryByText(/avg for/)).toBeNull();
  });

  it('flags a row the hub lists too few units for', () => {
    const short = { ...walk, filled: 1_200_000, listed: 1_200_000, covered: false };
    render(<Harness depthFor={(typeID) => (typeID === 34 ? short : undefined)} />);
    expect(within(row('Tritanium')).getByText('only 1.2M listed').className).toContain(
      'text-warning'
    );
  });

  it('drops the line from a row the pilot priced', () => {
    render(<Harness initial={{ 34: { overridePrice: 3 } }} depthFor={() => walk} />);
    expect(within(row('Tritanium')).queryByText(/avg for/)).toBeNull();
  });
});

describe('MaterialsTable item menu (issue #5381)', () => {
  const CATALOG: BlueprintCatalog = {
    ...EMPTY_BLUEPRINT_CATALOG,
    byProductTypeID: new Map([[9840, { blueprintTypeID: 9841 } as never]]),
    byBlueprintTypeID: new Map([[9841, { blueprintTypeID: 9841 } as never]]),
    typesById: { '34': { name: 'Tritanium' } as never },
  };
  const showInfo = vi.fn();
  const actions: ItemActions = {
    canAddToQuickbar: false,
    addToQuickbar: vi.fn(),
    showInfo,
    blueprints: CATALOG,
    blueprintFor: () => null,
    requestBlueprints: vi.fn(),
  };

  function Probe() {
    return <output data-testid="url">{useLocation().pathname + useLocation().search}</output>;
  }

  function Menu() {
    const navigate = useNavigate();
    const { itemMenuFor, itemActionsFor } = buildItemMenuProps(CATALOG, (typeId) =>
      navigate(bpcSourcingHref(typeId))
    );
    const exported = useTableExport({
      surface: 'build-materials',
      rows: MENU_LINES,
      columns: [{ header: 'Name', value: (row) => nameFor(row.typeID) }],
      source: 'rows',
    });
    return (
      <MaterialsTable
        materials={MENU_LINES}
        nameFor={nameFor}
        volumeFor={volumeFor}
        sourcing={undefined}
        pricesReady
        onSourcingChange={vi.fn()}
        exportProps={exported.tableProps}
        itemMenuFor={itemMenuFor}
        itemActionsFor={itemActionsFor}
      />
    );
  }

  function renderMenu() {
    return render(
      <ItemActionsContext.Provider value={actions}>
        <MemoryRouter>
          <Menu />
          <Probe />
        </MemoryRouter>
      </ItemActionsContext.Provider>
    );
  }

  async function openRowMenu(name: string) {
    const row = screen.getByText(name).closest('tr');
    fireEvent.contextMenu(row!);
    return screen.findAllByRole('menuitem');
  }

  it('lists Show info and View in Market, and carries no export: that is the table menu’s', async () => {
    renderMenu();
    const labels = (await openRowMenu('Tritanium')).map((item) => item.textContent);
    expect(labels).toContain('Show info');
    expect(labels).toContain('View in Market');
    expect(labels.some((label) => /export/i.test(label ?? ''))).toBe(false);
  });

  it('opens Show info for the row’s material', async () => {
    const user = userEvent.setup();
    renderMenu();
    await openRowMenu('Tritanium');
    await user.click(screen.getByRole('menuitem', { name: 'Show info' }));
    expect(showInfo).toHaveBeenCalledWith(34, 'Tritanium');
  });

  it('offers no BPC sourcing item for a material nothing builds', async () => {
    renderMenu();
    await openRowMenu('Tritanium');
    expect(screen.queryByRole('menuitem', { name: /BPC Sourcing/ })).not.toBeInTheDocument();
  });

  it('lands on BPC Sourcing searched for the blueprint', async () => {
    const user = userEvent.setup();
    renderMenu();
    await openRowMenu('Mechanical Parts');
    await user.click(screen.getByRole('menuitem', { name: 'Find BPC in BPC Sourcing' }));
    expect(screen.getByTestId('url')).toHaveTextContent(bpcSourcingHref(9841));
  });

  it('gives each row the same menu from its More actions button', async () => {
    const user = userEvent.setup();
    renderMenu();
    const row = screen.getByText('Mechanical Parts').closest('tr')!;
    await user.click(within(row).getByRole('button', { name: /More actions/ }));
    expect(await screen.findByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Find BPC in BPC Sourcing' })).toBeInTheDocument();
  });
});
