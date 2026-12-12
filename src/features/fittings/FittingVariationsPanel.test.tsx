import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { FittingVariationsPanel } from './FittingVariationsPanel';
import { fakeItemActions, FakeItemActions } from '@/features/market/__fixtures__/itemActions';
import type { VariationRow } from './useModuleVariations';
import { useVariationView } from './variationView';
import type { SwapChange } from '@/engine/fittings/swapChanges';
import type { UseCompareAttributesResult } from '@/features/market/useCompareAttributes';
import { db } from '@/db';
import { useHiddenVariationColumns } from './variationColumnsSetting';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { stubViewport } from '@/test/viewport';

const NO_ATTRIBUTES: UseCompareAttributesResult = { loading: false, error: false, data: null };
let attributes = NO_ATTRIBUTES;

vi.mock('@/features/market/useCompareAttributes', () => ({
  useCompareAttributes: () => attributes,
}));

afterEach(async () => {
  attributes = NO_ATTRIBUTES;
  await db.settings.clear();
  useHiddenVariationColumns.setState({ value: [], hydrated: false });
});

const FITTED = 999;

function ownStats(rateOfFire: Record<number, number>): UseCompareAttributesResult {
  return {
    loading: false,
    error: false,
    data: {
      dogmaByTypeId: new Map(
        Object.entries(rateOfFire).map(([typeId, value]) => [
          Number(typeId),
          [
            { attribute_id: 51, value },
            { attribute_id: 6, value: 12 },
          ],
        ])
      ),
      dictionary: {
        51: { name: 'Rate of fire', unit: 's', category: 'Weapon' },
        6: { name: 'Capacitor use', unit: 'GJ', category: 'Weapon' },
      },
      names: {},
    },
  };
}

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
    failed: false,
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

const onRetry = vi.fn();

function Harness({ rows, onSelect }: { rows: VariationRow[]; onSelect: (typeId: number) => void }) {
  const { view, dispatch } = useVariationView('test');
  return (
    <FittingVariationsPanel
      fittedTypeId={FITTED}
      fittedName="Fitted Launcher"
      rows={rows}
      onSelect={onSelect}
      onRetry={onRetry}
      view={view}
      dispatch={dispatch}
    />
  );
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

  it('shows a column for every stat any variant changes, with nothing folded away', () => {
    renderPanel(DELTA_ROWS);
    expect(screen.getByRole('columnheader', { name: /CPU used/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^EHP/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });

  it("shows each variant's own stats that differ, with the change from the fitted module", () => {
    attributes = ownStats({ [FITTED]: 10, 1: 12, 2: 9, 3: 10 });
    renderPanel(DELTA_ROWS);
    expect(screen.getByRole('columnheader', { name: /Rate of fire/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Capacitor use/ })).not.toBeInTheDocument();
    expect(within(rowOf('Alpha I')).getByText(/\(\+2/)).toBeInTheDocument();
    expect(within(rowOf('Beta II')).getByText(/\(−1/)).toBeInTheDocument();
  });

  it('hides a column from the column picker and keeps it hidden', async () => {
    const user = userEvent.setup();
    attributes = ownStats({ [FITTED]: 10, 1: 12, 2: 9, 3: 10 });
    renderPanel(DELTA_ROWS);
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Rate of fire' }));
    expect(screen.queryByRole('columnheader', { name: /Rate of fire/ })).not.toBeInTheDocument();
    expect(useHiddenVariationColumns.getState().value).toEqual(['attr:51']);
  });

  it('colours a lower CPU as better and names it for a screen reader', () => {
    renderPanel(DELTA_ROWS);
    const delta = within(rowOf('Alpha I')).getByText(/−2/);
    expect(delta).toHaveAttribute('data-verdict', 'better');
    expect(delta).toHaveTextContent(/better/);
  });

  it('opens a folded role change inline without swapping the module in', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const role: SwapChange = { kind: 'role', change: { key: 'optimal', before: 10, after: 12 } };
    renderPanel(
      DELTA_ROWS.map((r) => (r.typeId === 2 ? { ...r, delta: [...(r.delta ?? []), role] } : r)),
      onSelect
    );
    await user.click(within(rowOf('Beta II')).getByRole('button', { name: '1 more' }));
    expect(within(rowOf('Beta II')).getByRole('listitem')).toBeInTheDocument();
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
    expect(screen.queryByRole('columnheader', { name: /^EHP/ })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /CPU used/ })).toBeInTheDocument();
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
      within(screen.getByRole('columnheader', { name: /^EHP/ })).getByRole('button')
    );
    expect(screen.getAllByText('Tech I')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remove Beta II from the list' }));
    expect(screen.getAllByText('Tech I')).toHaveLength(2);
  });

  it('shows a failed variant as unknown, not loading, with one Retry line', async () => {
    const user = userEvent.setup();
    renderPanel([...DELTA_ROWS, row({ typeId: 4, name: 'Delta II', failed: true })]);
    expect(within(rowOf('Delta II')).queryByText('Loading')).not.toBeInTheDocument();
    expect(within(rowOf('Delta II')).getByText('Fit unknown')).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent("Couldn't work out how some variations change your fit.");
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('names the remove column without a raw placeholder', () => {
    renderPanel(DELTA_ROWS);
    expect(screen.getByRole('columnheader', { name: 'Remove' })).toBeInTheDocument();
  });

  describe('on a phone', () => {
    it('lays each change out as a labelled tile under Your fit and This module', () => {
      const restore = stubViewport(PHONE_QUERY);
      attributes = ownStats({ [FITTED]: 10, 1: 12, 2: 9, 3: 10 });
      renderPanel(DELTA_ROWS);
      const card = within(rowOf('Beta II'));
      expect(card.getByText('Your fit')).toBeInTheDocument();
      expect(card.getByText('This module')).toBeInTheDocument();
      expect(card.getAllByRole('term').map((term) => term.textContent)).toEqual(
        expect.arrayContaining(['CPU used', 'Rate of fire'])
      );
      expect(screen.queryByRole('columnheader', { name: /CPU used/ })).not.toBeInTheDocument();
      restore();
    });

    it('lets a long value wrap inside a tile while its difference stays in one piece', () => {
      const restore = stubViewport(PHONE_QUERY);
      attributes = ownStats({ [FITTED]: 10, 1: 12, 2: 9, 3: 10 });
      renderPanel(DELTA_ROWS);
      const own = rowOf('Beta II').querySelector('span.tabular-nums.break-words');
      expect(own).not.toBeNull();
      expect(own).not.toHaveClass('whitespace-nowrap');
      expect(own?.querySelector('span')).toHaveClass('whitespace-nowrap');
      restore();
    });

    it('shows no Loading line in the change box of a failed variant', () => {
      const restore = stubViewport(PHONE_QUERY);
      renderPanel([row({ typeId: 5, name: 'Broken I', failed: true })]);
      expect(within(rowOf('Broken I')).queryByText('Loading')).not.toBeInTheDocument();
      restore();
    });

    it('leaves out the change box for a variant that changes nothing', () => {
      const restore = stubViewport(PHONE_QUERY);
      renderPanel([row({ typeId: 5, name: 'Same I', delta: [], fits: true, canFly: true })]);
      expect(within(rowOf('Same I')).queryByText('Your fit')).not.toBeInTheDocument();
      restore();
    });
  });
});
