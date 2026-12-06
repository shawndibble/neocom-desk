import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { FittingVariationsPanel } from './FittingVariationsPanel';
import { fakeItemActions, FakeItemActions } from '@/features/market/__fixtures__/itemActions';
import type { VariationRow } from './useModuleVariations';
import { useVariationView } from './variationView';
import type { SwapChange } from '@/engine/fittings/swapChanges';

const cpu = (before: number, after: number): SwapChange => ({
  kind: 'stat',
  change: { key: 'cpuUsed', before, after },
});
const ehp = (before: number, after: number): SwapChange => ({
  kind: 'stat',
  change: { key: 'ehp', before, after },
});

function row(
  overrides: Partial<VariationRow> & Pick<VariationRow, 'typeId' | 'name'>
): VariationRow {
  return {
    metaGroupId: 2,
    metaGroupName: 'Tech II',
    delta: null,
    fits: null,
    overage: null,
    canFly: null,
    price: null,
    ...overrides,
  };
}

const ROWS: VariationRow[] = [row({ typeId: 2873, name: '200mm AutoCannon II' })];

const DELTA_ROWS: VariationRow[] = [
  row({
    typeId: 1,
    name: 'Alpha I',
    metaGroupId: 1,
    metaGroupName: 'Tech I',
    delta: [cpu(10, 8)],
    fits: true,
    canFly: true,
  }),
  row({
    typeId: 2,
    name: 'Beta II',
    delta: [cpu(10, 7), ehp(1000, 900)],
    fits: true,
    canFly: true,
  }),
  row({
    typeId: 3,
    name: 'Gamma Faction',
    metaGroupId: 4,
    metaGroupName: 'Faction',
    delta: [cpu(10, 9)],
    fits: false,
    canFly: true,
  }),
];

function Harness({ rows, onSelect }: { rows: VariationRow[]; onSelect: (typeId: number) => void }) {
  const { view, dispatch } = useVariationView('test');
  return <FittingVariationsPanel rows={rows} onSelect={onSelect} view={view} dispatch={dispatch} />;
}

function renderPanel(rows: VariationRow[] = ROWS, onSelect: (typeId: number) => void = vi.fn()) {
  const actions = fakeItemActions();
  const result = render(
    <MemoryRouter>
      <FakeItemActions actions={actions}>
        <Harness rows={rows} onSelect={onSelect} />
      </FakeItemActions>
    </MemoryRouter>
  );
  return { ...result, actions };
}

function rowOf(name: string): HTMLElement {
  const found = screen.getByText(name).closest('tr');
  if (!found) throw new Error(`expected a row for ${name}`);
  return found;
}

describe('FittingVariationsPanel', () => {
  it('still swaps the module in on a left-click row select', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderPanel(ROWS, onSelect);
    await user.click(rowOf('200mm AutoCannon II'));
    expect(onSelect).toHaveBeenCalledWith(2873);
  });

  it('opens an item context menu with Show info on right-click', async () => {
    const user = userEvent.setup();
    const { actions } = renderPanel();
    fireEvent.contextMenu(rowOf('200mm AutoCannon II'));
    await user.click(await screen.findByRole('menuitem', { name: 'Show info' }));
    expect(actions.showInfo).toHaveBeenCalledWith(2873, '200mm AutoCannon II');
  });

  it('right-click opens the menu without also swapping the module in', () => {
    const onSelect = vi.fn();
    renderPanel(ROWS, onSelect);
    fireEvent.contextMenu(rowOf('200mm AutoCannon II'));
    expect(screen.getByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows a column for a stat that two variants change and folds a stat only one changes', () => {
    renderPanel(DELTA_ROWS);
    expect(screen.getByRole('columnheader', { name: /CPU used/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /^EHP/ })).not.toBeInTheDocument();
    expect(within(rowOf('Beta II')).getByRole('button', { name: '1 more' })).toBeInTheDocument();
    expect(
      within(rowOf('Alpha I')).queryByRole('button', { name: /more/ })
    ).not.toBeInTheDocument();
  });

  it('colours a lower CPU as better and names it for a screen reader', () => {
    renderPanel(DELTA_ROWS);
    const delta = within(rowOf('Alpha I')).getByText(/−2/);
    expect(delta).toHaveAttribute('data-verdict', 'better');
    expect(delta).toHaveTextContent(/better/);
  });

  it('opens a folded change inline without swapping the module in', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderPanel(DELTA_ROWS, onSelect);
    await user.click(within(rowOf('Beta II')).getByRole('button', { name: '1 more' }));
    expect(within(rowOf('Beta II')).getByText(/EHP/)).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('removes a row from the list and shows it again from Show all', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderPanel(DELTA_ROWS, onSelect);
    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Beta II from the list' }));
    expect(screen.queryByText('Beta II')).not.toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByText(/Showing 2 of 3/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all 1 removed' }));
    expect(screen.getByText('Beta II')).toBeInTheDocument();
  });

  it('recomputes the columns from the rows left after a removal', async () => {
    const user = userEvent.setup();
    renderPanel(DELTA_ROWS);
    await user.click(screen.getByRole('button', { name: 'Remove Beta II from the list' }));
    await user.click(screen.getByRole('button', { name: 'Remove Gamma Faction from the list' }));
    expect(screen.queryByRole('columnheader', { name: /CPU used/ })).not.toBeInTheDocument();
  });

  it('stops offering more ticks once four are ticked', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 5 }, (_, i) => row({ typeId: i + 1, name: `Item ${i + 1}` }));
    renderPanel(many);
    for (let i = 1; i <= 4; i++) {
      await user.click(screen.getByRole('checkbox', { name: `Compare Item ${i}` }));
    }
    expect(screen.getByRole('checkbox', { name: 'Compare Item 5' })).toBeDisabled();
  });

  it('groups by tier until a stat column is sorted', async () => {
    const user = userEvent.setup();
    renderPanel(DELTA_ROWS);
    expect(screen.getAllByText('Faction')).toHaveLength(2);
    await user.click(
      within(screen.getByRole('columnheader', { name: /CPU used/ })).getByRole('button')
    );
    expect(screen.getAllByText('Faction')).toHaveLength(1);
    const names = screen.getAllByRole('row').map((r) => r.textContent ?? '');
    expect(names.findIndex((text) => text.includes('Beta II'))).toBeLessThan(
      names.findIndex((text) => text.includes('Alpha I'))
    );
  });

  it('flags a variant only when it does not fit, and leaves the Fits cell blank otherwise', () => {
    renderPanel(DELTA_ROWS);
    expect(within(rowOf('Alpha I')).queryByText('Fits')).not.toBeInTheDocument();
    expect(within(rowOf('Gamma Faction')).getByText("Doesn't fit")).toBeInTheDocument();
  });

  it('puts an unchanged variant between the better and the worse ones when sorted', async () => {
    const user = userEvent.setup();
    const rows = [
      row({ typeId: 1, name: 'Worse', delta: [cpu(10, 12)] }),
      row({ typeId: 2, name: 'Same', delta: [ehp(1, 2)] }),
      row({ typeId: 3, name: 'Better', delta: [cpu(10, 8)] }),
      row({ typeId: 4, name: 'Better too', delta: [cpu(10, 7)] }),
    ];
    renderPanel(rows);
    await user.click(
      within(screen.getByRole('columnheader', { name: /CPU used/ })).getByRole('button')
    );
    const order = screen
      .getAllByRole('row')
      .map((r) => r.textContent ?? '')
      .map((text) => ['Better too', 'Better', 'Same', 'Worse'].find((n) => text.includes(n)))
      .filter(Boolean);
    expect(order).toEqual(['Better too', 'Better', 'Same', 'Worse']);
  });

  it('goes back to tier groups when the sorted stat column disappears after removals', async () => {
    const user = userEvent.setup();
    renderPanel(DELTA_ROWS);
    await user.click(
      within(screen.getByRole('columnheader', { name: /CPU used/ })).getByRole('button')
    );
    expect(screen.getAllByText('Tech I')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remove Beta II from the list' }));
    await user.click(screen.getByRole('button', { name: 'Remove Gamma Faction from the list' }));
    expect(screen.getAllByText('Tech I')).toHaveLength(2);
  });

  it('names the remove column without a raw placeholder', () => {
    renderPanel(DELTA_ROWS);
    expect(screen.getByRole('columnheader', { name: 'Remove' })).toBeInTheDocument();
  });
});
