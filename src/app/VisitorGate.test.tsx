import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { VisitorGate } from './VisitorGate';
import type { AppRoutePath } from './routeScopes';

function renderAt(pathname: string, path: AppRoutePath) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route
          path="*"
          element={
            <VisitorGate path={path}>
              <p>real page</p>
            </VisitorGate>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await db.characters.clear();
});

describe('VisitorGate', () => {
  it('shows a titled blank page with a login card in place of a pilot page', async () => {
    renderAt('/mail', '/mail');
    expect(await screen.findByRole('heading', { name: 'Mail' })).toBeInTheDocument();
    expect(screen.getByText('Log in to see your own data on this page.')).toBeInTheDocument();
    expect(screen.queryByText('real page')).not.toBeInTheDocument();
  });

  it('keeps the page tabs on the blank page', async () => {
    renderAt('/mining/tax', '/mining');
    expect(await screen.findByRole('tab', { name: /survey/i })).toBeInTheDocument();
    expect(screen.queryByText('real page')).not.toBeInTheDocument();
  });

  it('lists only the tabs the nav lists, never an alias tab', async () => {
    renderAt('/wallet/balance', '/wallet');
    expect(await screen.findByRole('tab', { name: 'Journal' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /transactions/i })).not.toBeInTheDocument();
  });

  it('leaves the in-page view switch of Contacts out of the tabs', async () => {
    renderAt('/contacts/character', '/contacts');
    expect(await screen.findByRole('tab', { name: 'NPC Standings' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /across/i })).not.toBeInTheDocument();
  });

  it('renders a visitor-open tab of a pilot page', async () => {
    renderAt('/mining/survey', '/mining');
    expect(await screen.findByText('real page')).toBeInTheDocument();
  });

  it('renders a visitor-open tab on the first paint, without waiting for the Character count', () => {
    renderAt('/mining/survey', '/mining');
    expect(screen.getByText('real page')).toBeInTheDocument();
  });

  it('renders the page when a Character exists', async () => {
    await db.characters.put({ characterId: 1, name: 'Pilot One', ownerHash: 'oh', addedAt: 0 });
    renderAt('/mail', '/mail');
    expect(await screen.findByText('real page')).toBeInTheDocument();
  });
});
