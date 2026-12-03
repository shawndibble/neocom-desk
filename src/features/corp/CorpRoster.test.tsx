import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { CorpRosterTable, type RosterRow } from './CorpRoster';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';

const row = (characterId: number, isDark: boolean): RosterRow => ({
  characterId,
  name: `Member ${characterId}`,
  standing: {
    characterId,
    lastSeenMs: 0,
    neverSeen: false,
    darkForMs: isDark ? 90 * 86_400_000 : 86_400_000,
    isDark,
  },
  shipName: null,
  shipTypeId: null,
  locationName: null,
  locationId: null,
  startMs: null,
  roles: null,
  isSelf: false,
  isCeo: false,
});

describe('CorpRosterTable', () => {
  it('says "dark" in the Last seen cell of a dark member only', () => {
    render(
      <MemoryRouter>
        <CorpRosterTable rows={[row(1, true), row(2, false)]} />
      </MemoryRouter>
    );
    const cells = document.querySelectorAll('td[data-label="Last seen"]');
    expect(cells).toHaveLength(2);
    expect(cells[1]).toHaveTextContent(/dark/i);
    expect(cells[0]).not.toHaveTextContent(/dark/i);
  });

  it('links a station location to Place Info, a system to Route Safety, and leaves Abyssal plain', () => {
    render(
      <MemoryRouter>
        <CorpRosterTable
          rows={[
            { ...row(1, false), locationId: 60003760, locationName: 'Jita IV - Moon 4' },
            { ...row(2, false), locationId: 30000142, locationName: 'Jita' },
            { ...row(3, false), locationId: 32000123, locationName: 'AD123' },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: 'Jita IV - Moon 4' })).toHaveAttribute(
      'href',
      expect.stringContaining('info=place-60003760')
    );
    expect(screen.getByRole('link', { name: 'Jita' })).not.toHaveAttribute(
      'href',
      expect.stringContaining('info=place-')
    );
    expect(screen.getByText('AD123')).not.toHaveAttribute('href');
    expect(screen.queryByRole('link', { name: 'AD123' })).toBeNull();
  });

  it('opens the ⋮ with the member actions', async () => {
    render(
      <MemoryRouter>
        <CorpRosterTable rows={[row(1, false)]} />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /More actions for Member 1/ }));
    expect(await screen.findByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Open in EVE/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /zKillboard/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Copy name' })).toBeInTheDocument();
  });

  describe('player groups', () => {
    it('shows a quiet group badge, with the other characters in its tooltip', async () => {
      render(
        <MemoryRouter>
          <CorpRosterTable
            rows={[
              { ...row(1, false), group: { size: 3, names: ['Alt A', 'Alt B'] } },
              row(2, false),
            ]}
          />
        </MemoryRouter>
      );
      const badge = screen.getByText('Group of 3');
      expect(badge.closest('button, a')).toBeNull();
      expect(screen.queryAllByText(/^Group of/)).toHaveLength(1);
      await userEvent.tab();
      badge.parentElement?.focus();
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Alt A, Alt B');
    });

    it('offers Group with to officers, in the row menu only when wired', async () => {
      const onGroupWith = vi.fn();
      const { rerender } = render(
        <MemoryRouter>
          <CorpRosterTable rows={[row(1, false)]} />
        </MemoryRouter>
      );
      await userEvent.click(screen.getByRole('button', { name: /More actions for Member 1/ }));
      expect(screen.queryByRole('menuitem', { name: /Group with/ })).not.toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      rerender(
        <MemoryRouter>
          <CorpRosterTable rows={[row(1, false)]} onGroupWith={onGroupWith} />
        </MemoryRouter>
      );
      await userEvent.click(screen.getByRole('button', { name: /More actions for Member 1/ }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Group with' }));
      expect(onGroupWith).toHaveBeenCalledWith(expect.objectContaining({ characterId: 1 }));
    });
  });

  it('offers Show in Players view only on a grouped row, when wired', async () => {
    const onShow = vi.fn();
    const grouped = { ...row(1, false), group: { size: 2, names: ['Alt A'] } };
    render(
      <MemoryRouter>
        <CorpRosterTable
          rows={[grouped, row(2, false)]}
          onGroupWith={vi.fn()}
          onShowInPlayers={onShow}
        />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /More actions for Member 2/ }));
    expect(screen.queryByRole('menuitem', { name: 'Show in Players view' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /More actions for Member 1/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Show in Players view' }));
    expect(onShow).toHaveBeenCalledWith(expect.objectContaining({ characterId: 1 }));
  });

  describe('Joined date follows the Time format setting', () => {
    const JOINED = Date.UTC(2026, 2, 10, 23, 30);
    const zone = process.env.TZ;
    afterEach(() => {
      process.env.TZ = zone;
      useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: true });
    });

    it.each(['local', 'eve'] as const)('shows the %s day', (format) => {
      process.env.TZ = 'Pacific/Auckland';
      useTimeFormat.setState({ value: format, hydrated: true });
      render(
        <MemoryRouter>
          <CorpRosterTable rows={[{ ...row(1, false), startMs: JOINED }]} />
        </MemoryRouter>
      );
      const cell = document.querySelector('td[data-label="Joined"]');
      expect(cell).toHaveTextContent(
        formatDateOnly(new Date(JOINED), format === 'eve' ? 'UTC' : undefined)
      );
      expect(formatDateOnly(new Date(JOINED), 'UTC')).not.toBe(formatDateOnly(new Date(JOINED)));
    });
  });
});
