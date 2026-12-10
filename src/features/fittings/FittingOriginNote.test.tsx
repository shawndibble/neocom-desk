import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { FittingOriginNote } from './FittingOriginNote';
import { CONTRACT_FITTING_ORIGIN } from './fittingRoutes';

function Where() {
  const { pathname, search, state } = useLocation();
  return (
    <>
      <p>{`${pathname}${search}`}</p>
      <output>{JSON.stringify(state)}</output>
    </>
  );
}

function renderNote(state: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/ships/fittings/edit', search: '?f=CODE', state }]}>
      <FittingOriginNote />
      <Where />
    </MemoryRouter>
  );
}

describe('FittingOriginNote', () => {
  it('says a Fitting opened from a contract was inferred from its contents', () => {
    renderNote(CONTRACT_FITTING_ORIGIN);
    expect(screen.getByRole('status')).toHaveTextContent('Inferred from contract contents.');
  });

  it('goes away when dismissed and leaves the Fitting open', async () => {
    renderNote(CONTRACT_FITTING_ORIGIN);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('/ships/fittings/edit?f=CODE')).toBeInTheDocument();
  });

  it('keeps the rest of the history state when dismissed, so Undo survives', async () => {
    const fitHistory = { session: 's', depth: 2 };
    renderNote({ ...CONTRACT_FITTING_ORIGIN, fitHistory });
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText(JSON.stringify({ fitHistory }))).toBeInTheDocument();
  });

  it('shows nothing for a Fitting opened any other way', () => {
    renderNote(null);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
