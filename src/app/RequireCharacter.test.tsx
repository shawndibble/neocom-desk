import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { RequireCharacter } from './RequireCharacter';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RequireCharacter isKnownPath={(p) => p !== '/nowhere'} />}>
          <Route path="/market" element={<p>market browser</p>} />
          <Route path="*" element={<p>shell not found</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await db.characters.clear();
});

async function addCharacter(): Promise<void> {
  await db.characters.put({ characterId: 1, name: 'Pilot One', ownerHash: 'oh', addedAt: 0 });
}

describe('RequireCharacter', () => {
  it('shows the boot screen while the character lookup is still in flight', () => {
    renderAt('/market');
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('renders a known route inside the shell with no Character, with no redirect', async () => {
    renderAt('/market');
    expect(await screen.findByText('market browser')).toBeInTheDocument();
  });

  it('lets a logged-in Character through', async () => {
    await addCharacter();
    renderAt('/market');
    expect(await screen.findByText('market browser')).toBeInTheDocument();
  });

  it('shows the bare not-found page for an unknown path with no Character', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('keeps an unknown path inside the shell for a logged-in Character', async () => {
    await addCharacter();
    renderAt('/nowhere');
    expect(await screen.findByText('shell not found')).toBeInTheDocument();
  });
});
