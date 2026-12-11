import { HOUR_MS } from '@/lib/age';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { StoredWar, StoredWars } from '@/engine/wars';
import { AtWarFact } from './AtWarFact';

const loadActiveWarsList = vi.fn<() => Promise<StoredWars | null>>();
vi.mock('./activeWars', () => ({ loadActiveWarsList: () => loadActiveWarsList() }));
vi.mock('@/features/character/useEntityName', () => ({
  useEntityName: (id: number | undefined) => (id === undefined ? null : `Corp ${id}`),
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
    expect(screen.getByText('1 active, 1 pending')).toBeInTheDocument();
    expect(screen.getByText('Corp 201')).toBeInTheDocument();
    expect(screen.getByText('Corp 202')).toBeInTheDocument();
  });

  it('names three parties and opens the rest on request', async () => {
    renderFact([1, 2, 3, 4, 5].map((id) => war(id)));
    await screen.findByText('At war');
    expect(screen.queryByText('Corp 205')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getByText('Corp 205')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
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
    await Promise.resolve();
    expect(container.querySelector('dt')).toBeNull();
    expect(screen.queryByText(/war/i)).not.toBeInTheDocument();
  });
});
