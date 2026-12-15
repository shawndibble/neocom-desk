import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchSelect } from './SearchSelect';

const REGIONS = [
  { id: 10000002, name: 'The Forge' },
  { id: 10000043, name: 'Domain' },
  { id: 10000032, name: 'Sinq Laison' },
  { id: 10000030, name: 'Heimatar' },
];

function Harness({
  allLabel,
  initial = null,
  onChange,
}: {
  allLabel?: string;
  initial?: number | null;
  onChange?: (id: number | null) => void;
}) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <SearchSelect
      options={REGIONS}
      value={value}
      onChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
      allLabel={allLabel}
      searchPlaceholder="Search regions…"
      noResultsLabel="No matching regions"
      aria-label="Region"
    />
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Region' });
const optionNames = () =>
  screen.getAllByRole('option').map((o) => o.textContent?.replace(/^✓/, ''));

describe('SearchSelect', () => {
  it('shows the accent focus ring on keyboard focus', () => {
    render(<Harness />);
    const el = screen.getByRole('combobox', { name: 'Region' });
    expect(el).toHaveClass('focus-visible:outline-2', 'focus-visible:outline-accent');
    expect(el).not.toHaveClass('outline-none');
  });

  it('lists regions alphabetically whatever order they arrive in', async () => {
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" />);
    await user.click(trigger());
    expect(optionNames()).toEqual([
      'All regions',
      'Domain',
      'Heimatar',
      'Sinq Laison',
      'The Forge',
    ]);
  });

  it('shows the selected name, and All maps back to null', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" initial={10000002} onChange={onChange} />);
    expect(trigger()).toHaveTextContent('The Forge');
    await user.click(trigger());
    expect(screen.getByRole('option', { name: 'The Forge' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await user.click(screen.getByRole('option', { name: 'All regions' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(trigger()).toHaveTextContent('All regions');
  });

  it('filters by case-insensitive substring, keeping All pinned on top', async () => {
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" />);
    await user.click(trigger());
    await user.type(screen.getByRole('combobox', { name: 'Search regions…' }), 'FOR');
    expect(optionNames()).toEqual(['All regions', 'The Forge']);

    await user.type(screen.getByRole('combobox', { name: 'Search regions…' }), 'zzz');
    expect(optionNames()).toEqual(['All regions']);
    expect(screen.getByText('No matching regions', { selector: 'p' })).toBeInTheDocument();
  });

  it('picks with the keyboard', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" onChange={onChange} />);
    await user.click(trigger());
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(10000030);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Heimatar');

    await user.click(trigger());
    await user.keyboard('{End}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(10000002);
  });

  it('Enter after typing takes the first match', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" onChange={onChange} />);
    await user.click(trigger());
    await user.keyboard('sinq{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(10000032);
  });

  it('has no All option when allLabel is omitted', async () => {
    const user = userEvent.setup();
    render(<Harness initial={10000043} />);
    expect(trigger()).toHaveTextContent('Domain');
    await user.click(trigger());
    expect(optionNames()).toEqual(['Domain', 'Heimatar', 'Sinq Laison', 'The Forge']);
  });

  it('names the dialog and announces no results', async () => {
    const user = userEvent.setup();
    render(<Harness allLabel="All regions" />);
    await user.click(trigger());
    expect(screen.getByRole('dialog', { name: 'Region' })).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search regions…'), 'zzzz');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('No matching regions')
    );
    expect(screen.getByText('No matching regions', { selector: 'p' })).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });
});

describe('SearchSelect groups', () => {
  it('heads each group, keeps the group order, filters within them and picks a text id', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchSelect<string>
        options={[
          { id: 'b', name: 'Zealot', group: 'Mine' },
          { id: 'a', name: 'Apocalypse', group: 'Mine' },
          { id: 'c', name: 'Logi Scimitar', group: 'In game' },
        ]}
        value={null}
        onChange={onChange}
        placeholder="Pick a fitting…"
        searchPlaceholder="Search fittings…"
        noResultsLabel="No matching fittings"
        aria-label="Fitting"
      />
    );
    await user.click(screen.getByRole('combobox', { name: 'Fitting' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Apocalypse',
      'Zealot',
      'Logi Scimitar',
    ]);
    expect(within(screen.getByRole('group', { name: 'Mine' })).getAllByRole('option')).toHaveLength(
      2
    );

    await user.type(screen.getByRole('combobox', { name: 'Search fittings…' }), 'logi');
    expect(screen.queryByText('Mine')).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('c');
  });
});
