import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { readFittingOrigin } from '@/features/fittings/fittingRoutes';
import { contractFittingLocation } from './contractFittingLink';
import { OpenAsFittingLink } from './OpenAsFittingLink';

vi.mock('./contractFittingLink', () => ({ contractFittingLocation: vi.fn() }));

const LINES = [{ type_id: 587, quantity: 1, is_included: true }];

function Editor() {
  const location = useLocation();
  return (
    <p>
      editor {location.search} {readFittingOrigin(location.state)}
    </p>
  );
}

function renderLink(lines: typeof LINES | undefined) {
  return render(
    <MemoryRouter initialEntries={['/contracts']}>
      <Routes>
        <Route path="/contracts" element={<OpenAsFittingLink contractId={7} lines={lines} />} />
        <Route path="/ships/fittings/edit" element={<Editor />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('OpenAsFittingLink', () => {
  beforeEach(() => vi.mocked(contractFittingLocation).mockReset());

  it('opens the editor on the inferred Fitting, marked as inferred from the contract', async () => {
    vi.mocked(contractFittingLocation).mockResolvedValue({
      pathname: '/ships/fittings/edit',
      search: '?f=CODE',
    });
    renderLink(LINES);
    await userEvent.click(await screen.findByRole('link', { name: 'Open as Fitting' }));
    expect(screen.getByText('editor ?f=CODE contract')).toBeInTheDocument();
  });

  it('shows nothing when the contents are not one fitted ship', async () => {
    vi.mocked(contractFittingLocation).mockResolvedValue(null);
    const { container } = renderLink(LINES);
    await waitFor(() => expect(contractFittingLocation).toHaveBeenCalledWith(LINES));
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing before the items are read', () => {
    const { container } = renderLink(undefined);
    expect(container).toBeEmptyDOMElement();
    expect(contractFittingLocation).not.toHaveBeenCalled();
  });
});
