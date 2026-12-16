import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { VisitorSignInCard } from './VisitorSignInCard';

const begin = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('@/app/loginFlow', () => ({ beginEveLogin: begin }));

describe('VisitorSignInCard', () => {
  it('shows the line and starts EVE login on click', async () => {
    render(<VisitorSignInCard>Sign in to check if you can fly it</VisitorSignInCard>);
    expect(screen.getByText('Sign in to check if you can fly it')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button'));
    expect(begin).toHaveBeenCalledOnce();
  });
});
