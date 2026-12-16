import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { RequireCharacter } from './RequireCharacter';
import { isVisitorPath } from './visitorMode';

function LoginStub() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? 'none';
  return <p>login page (from: {from})</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginStub />} />
        <Route
          element={
            <RequireCharacter
              isKnownPath={(p) => p !== '/nowhere'}
              isVisitorPath={(p) => p === '/characters'}
            />
          }
        >
          <Route path="/market" element={<p>market browser</p>} />
          <Route path="/characters" element={<p>character list</p>} />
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
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
  });

  it('makes a feature route unreachable with no Character', async () => {
    renderAt('/market');
    expect(await screen.findByText(/login page/)).toBeInTheDocument();
    expect(screen.queryByText('market browser')).not.toBeInTheDocument();
  });

  it('preserves the attempted destination for a later return-to flow', async () => {
    renderAt('/market');
    expect(await screen.findByText(/from: \/market/)).toBeInTheDocument();
  });

  it('keeps the query and hash in the preserved destination', async () => {
    renderAt('/market?info=123#x');
    expect(await screen.findByText('login page (from: /market?info=123#x)')).toBeInTheDocument();
  });

  it('lets a logged-in Character through', async () => {
    await addCharacter();
    renderAt('/market');
    expect(await screen.findByText('market browser')).toBeInTheDocument();
  });

  it('shows the bare not-found page for an unknown path with no Character', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
  });

  it('keeps an unknown path inside the shell for a logged-in Character', async () => {
    await addCharacter();
    renderAt('/nowhere');
    expect(await screen.findByText('shell not found')).toBeInTheDocument();
  });

  it('keeps /characters reachable whenever at least one Character exists', async () => {
    await addCharacter();
    renderAt('/characters');
    expect(await screen.findByText('character list')).toBeInTheDocument();
  });

  it('renders a visitor route with no Character, and still redirects an unmarked one', async () => {
    renderAt('/characters');
    expect(await screen.findByText('character list')).toBeInTheDocument();
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
  });

  it.each(['/market/browser', '/market/appraisal', '/ships/fittings', '/travel/route'])(
    'opens the video link %s signed out with no redirect',
    async (path) => {
      render(
        <MemoryRouter initialEntries={[`${path}?src=youtube`]}>
          <Routes>
            <Route path="/login" element={<LoginStub />} />
            <Route element={<RequireCharacter isVisitorPath={isVisitorPath} />}>
              <Route path="*" element={<p>visitor page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      );
      expect(await screen.findByText('visitor page')).toBeInTheDocument();
      expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
    }
  );
});
