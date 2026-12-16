import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { SignInCard } from './SignInCard';

describe('SignInCard', () => {
  it('shows the line and signs in on click', async () => {
    const onSignIn = vi.fn();
    render(<SignInCard onSignIn={onSignIn}>Sign in to see your orders.</SignInCard>);
    expect(screen.getByText('Sign in to see your orders.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button'));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });
});
