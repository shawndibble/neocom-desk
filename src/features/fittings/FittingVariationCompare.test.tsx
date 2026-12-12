import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { FittingVariationCompare } from './FittingVariationCompare';
import type { VariationRow } from './useModuleVariations';
import type { SwapChange } from '@/engine/fittings/swapChanges';
import type { UseCompareAttributesResult } from '@/features/market/useCompareAttributes';

const attributes: UseCompareAttributesResult = {
  loading: false,
  error: false,
  data: {
    dogmaByTypeId: new Map([
      [
        10,
        [
          { attribute_id: 1, value: 505 },
          { attribute_id: 2, value: 120 },
        ],
      ],
      [
        11,
        [
          { attribute_id: 1, value: 545 },
          { attribute_id: 2, value: 120 },
        ],
      ],
    ]),
    dictionary: {
      1: { name: 'Max velocity bonus', unit: '%', category: 'Propulsion' },
      2: { name: 'Capacitor use', unit: 'GJ', category: 'Propulsion' },
    },
    names: {},
  },
};

vi.mock('@/features/market/useCompareAttributes', () => ({
  useCompareAttributes: () => attributes,
}));

const speed: SwapChange = {
  kind: 'stat',
  change: { key: 'maxVelocity', before: 2380, after: 2480 },
};

const ROW: VariationRow = {
  typeId: 11,
  name: 'Dread Guristas MWD',
  metaGroupId: 4,
  metaGroupName: 'Faction',
  delta: [speed],
  fits: true,
  overage: null,
  canFly: true,
  price: 38_000_000,
  failed: false,
};

function renderCompare(overrides: Partial<Parameters<typeof FittingVariationCompare>[0]> = {}) {
  const props = {
    fittedTypeId: 10,
    fittedName: '50MN MWD II',
    rows: [ROW],
    dispatch: vi.fn(),
    onSwap: vi.fn(),
    ...overrides,
  };
  render(
    <MemoryRouter>
      <FittingVariationCompare {...props} />
    </MemoryRouter>
  );
  return props;
}

describe('FittingVariationCompare', () => {
  it("shows the module's own attributes that differ, with the change against the fitted one", () => {
    renderCompare();
    const velocityBonus = screen.getByRole('row', { name: /Max velocity bonus/ });
    expect(within(velocityBonus).getByText(/545/)).toHaveTextContent(/\(\+40\)/);
    expect(screen.queryByText('Capacitor use')).not.toBeInTheDocument();
  });

  it('lists the whole-fit stat deltas under Your fit', () => {
    renderCompare();
    expect(screen.getByText('Your fit')).toBeInTheDocument();
    const row = screen.getByText('Max velocity (m/s)').closest('tr');
    if (!row) throw new Error('expected a row');
    expect(within(row).getByText(/\+100/)).toHaveAttribute('data-verdict', 'better');
  });

  it('swaps a variant in from its column', async () => {
    const user = userEvent.setup();
    const props = renderCompare();
    await user.click(screen.getByRole('button', { name: 'Swap in' }));
    expect(props.onSwap).toHaveBeenCalledWith(11);
  });

  it('drops a column and goes back to the list', async () => {
    const user = userEvent.setup();
    const props = renderCompare();
    await user.click(screen.getByRole('button', { name: 'Remove Dread Guristas MWD' }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'pick', typeId: 11 });
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    expect(props.dispatch).toHaveBeenCalledWith({ type: 'back' });
  });

  it('says so when the attributes could not be loaded', () => {
    attributes.error = true;
    attributes.data = null;
    renderCompare();
    expect(screen.getByText("Could not load this module's attributes.")).toBeInTheDocument();
  });
});
