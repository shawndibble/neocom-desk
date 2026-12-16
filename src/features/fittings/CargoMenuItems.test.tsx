import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { RowMoreActions } from '@/components/ui';
import { FakeItemActions } from '@/features/market/__fixtures__/itemActions';
import { CargoMenuItems, FittingItemMenu } from './FittingItemMenu';
import { FittingItemActionsProvider } from './fittingItemActions';
import { fakeItemActions } from './__fixtures__/itemActions';

function renderMenu(full: boolean) {
  const actions = fakeItemActions(
    { names: { 3090: 'Railgun' }, racks: { 3090: 'high' } },
    { canFitFromCargo: () => !full, slotCount: () => 3 }
  );
  render(
    <MemoryRouter>
      <FakeItemActions>
        <FittingItemActionsProvider value={actions}>
          <FittingItemMenu name="Railgun" items={<CargoMenuItems typeId={3090} />}>
            <div>
              <RowMoreActions />
            </div>
          </FittingItemMenu>
        </FittingItemActionsProvider>
      </FakeItemActions>
    </MemoryRouter>
  );
  fireEvent.pointerDown(screen.getByRole('button', { name: 'More actions for Railgun' }), {
    button: 0,
    pointerType: 'mouse',
  });
  return actions;
}

describe('cargo module menu', () => {
  it('fits to the first free slot', async () => {
    const actions = renderMenu(false);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Fit to first free slot' }));
    expect(actions.fitFromCargo).toHaveBeenCalledWith(3090, 'high', 'firstFree');
    expect(screen.queryByText('Nothing fitted takes this')).toBeNull();
  });

  it('fits into a chosen slot', async () => {
    const actions = renderMenu(false);
    const trigger = await screen.findByRole('menuitem', { name: 'Fit into' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.click(await screen.findByRole('menuitem', { name: /2$/ }));
    expect(actions.fitFromCargo).toHaveBeenCalledWith(3090, 'high', 1);
  });

  it('disables first free when the rack is full', async () => {
    const actions = renderMenu(true);
    const item = await screen.findByRole('menuitem', { name: 'Fit to first free slot' });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(item);
    expect(actions.fitFromCargo).not.toHaveBeenCalled();
  });
});
