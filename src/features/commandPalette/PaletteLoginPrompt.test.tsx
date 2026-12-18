import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';

const mocks = vi.hoisted(() => ({ begin: vi.fn() }));
vi.mock('@/app/loginFlow', () => ({ beginAddCharacterLogin: mocks.begin }));

import { PaletteLoginPrompt } from './PaletteLoginPrompt';

describe('PaletteLoginPrompt', () => {
  beforeEach(() => vi.resetAllMocks());

  it('says there are no results and offers the EVE login', async () => {
    mocks.begin.mockResolvedValue(undefined);
    render(<PaletteLoginPrompt />);
    expect(screen.getByText(/no results found/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /log in with eve online/i }));
    expect(mocks.begin).toHaveBeenCalledOnce();
  });

  it('shows the failure when the login cannot start', async () => {
    mocks.begin.mockRejectedValue(new Error('no network'));
    render(<PaletteLoginPrompt />);
    await userEvent.click(screen.getByRole('button', { name: /log in with eve online/i }));
    expect(await screen.findByText(/start the login/i)).toBeInTheDocument();
  });
});
