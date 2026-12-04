import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { JoinRequestsList } from './JoinRequestsList';

describe('JoinRequestsList', () => {
  it('shows an error with Retry when the read failed', async () => {
    const onRetry = vi.fn();
    render(
      <JoinRequestsList
        requests={[]}
        characterId={1}
        communityId="c"
        onDecided={() => undefined}
        failed
        onRetry={onRetry}
      />
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
