import { HOUR_MS } from '@/lib/age';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { StoredWar, StoredWars } from '@/engine/wars';
import { AtWarFact } from './AtWarFact';

const loadActiveWarsList = vi.fn<() => Promise<StoredWars | null>>();
vi.mock('./activeWars', () => ({ loadActiveWarsList: () => loadActiveWarsList() }));
vi.mock('@/features/character/names', () => ({
  resolveNames: async (ids: readonly number[]) => new Map(ids.map((id) => [id, `Corp ${id}`])),
}));

function war(id: number, over: Partial<StoredWar> = {}): StoredWar {
  const now = Date.now();
  return {
    id,
    declared: now - 30 * HOUR_MS,
    started: now - 6 * HOUR_MS,
    mutual: false,
    openForAllies: false,
    aggressor: { corporationId: 100, iskDestroyed: 0, shipsKilled: 0 },
    defender: { corporationId: 200 + id, iskDestroyed: 0, shipsKilled: 0 },
    allies: [],
    ...over,
  };
}

function renderFact(wars: readonly StoredWar[] | null) {
  loadActiveWarsList.mockResolvedValue(
    wars === null ? null : { updatedAt: Date.now() - HOUR_MS, wars: [...wars] }
  );
  return render(
    <MemoryRouter>
      <dl>
        <AtWarFact corporationId={100} />
      </dl>
    </MemoryRouter>
  );
}

beforeEach(() => loadActiveWarsList.mockReset());

describe('AtWarFact', () => {
  it('names the other side of a war the corporation declared, with active and pending counts', async () => {
    renderFact([war(1), war(2, { started: Date.now() + HOUR_MS })]);
    expect(await screen.findByText('At war')).toBeInTheDocument();
    expect(screen.getByText('1 active, 1 pending:')).toBeInTheDocument();
    expect(await screen.findByText('Corp 201')).toBeInTheDocument();
    expect(screen.getByText('Corp 202')).toBeInTheDocument();
    expect(screen.getByText('Open wars list updated 1h ago')).toBeInTheDocument();
  });

  it('names three parties and opens the rest in place, then closes them again', async () => {
    renderFact([1, 2, 3, 4, 5].map((id) => war(id)));
    await screen.findByText('Corp 201');
    expect(screen.queryByText('Corp 205')).not.toBeInTheDocument();
    const more = screen.getByRole('button', { name: '+2 more' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
    expect(await screen.findByText('Corp 205')).toBeInTheDocument();
    const fewer = screen.getByRole('button', { name: 'Show fewer' });
    expect(fewer).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(fewer);
    expect(screen.queryByText('Corp 205')).not.toBeInTheDocument();
  });

  it.each([
    [
      'no matching war',
      [war(1, { aggressor: { corporationId: 9, iskDestroyed: 0, shipsKilled: 0 } })],
    ],
    ['a stale or failed list', null],
  ])('shows nothing for %s', async (_label, wars) => {
    const { container } = renderFact(wars);
    await vi.waitFor(() => expect(loadActiveWarsList).toHaveBeenCalled());
    await act(async () => {
      await loadActiveWarsList.mock.results[0]?.value;
    });
    expect(container.querySelector('dt')).toBeNull();
    expect(screen.queryByText(/war/i)).not.toBeInTheDocument();
  });
});
