import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { PayoutShareActions } from './PayoutShareActions';

describe('PayoutShareActions', () => {
  it('opens one menu with copy and open in EVE options', async () => {
    render(<PayoutShareActions characterId={91000009} pilotName="Juno Castellan" isk={21400000} />);
    await userEvent.click(screen.getByRole('button', { name: 'More actions for Juno Castellan' }));
    expect(screen.getByRole('menuitem', { name: 'Copy name' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Copy amount' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Open in EVE/ })).toBeInTheDocument();
  });
});
