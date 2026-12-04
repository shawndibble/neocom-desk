import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { useJumpDriveRange } from '../jumpDrive/jumpDriveStore';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import { SystemDrawer, SystemSlideOver } from './SystemPanel';

vi.mock('./registry', () => ({ PANEL_SECTIONS: [] }));

const RENS = 30002510;
const rens: MapSystem = {
  id: RENS,
  name: 'Rens',
  security: 0.9,
  x: 0,
  y: 0,
  regionId: 1,
  constellationId: 2,
};
const model = {
  regionName: () => 'Heimatar',
  constellationName: () => 'Frar',
} as unknown as StarMapModel;
const props = {
  system: rens,
  model,
  layer: layerById('security'),
  data: { values: new Map(), fetchedAt: null, status: 'ready' } as LayerData<unknown>,
  trip: {} as MapTrip,
  onClose: () => {},
};

beforeEach(async () => {
  useJumpDriveRange.setState({ originId: null, shipClass: null });
  await useSystemNotes.getState().hydrate();
  await useSystemNotes.getState().setValue({});
});

async function openMore() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'More actions' }));
  return { user, menu: await screen.findByRole('menu') };
}

describe('System panel ⋮ More actions', () => {
  it('holds the rare actions on a phone: Add note, Jump Drive Range and the outside links', async () => {
    render(<SystemDrawer {...props} />, { wrapper: MemoryRouter });
    const { user, menu } = await openMore();

    expect(within(menu).getByRole('menuitem', { name: 'Add note' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Place info' })).toBeNull();
    expect(
      within(menu).getByRole('menuitem', { name: 'Rens on zKillboard (opens in a new tab)' })
    ).toHaveAttribute('href', expect.stringContaining(String(RENS)));
    expect(
      within(menu).getByRole('menuitem', { name: 'Rens on DOTLAN (opens in a new tab)' })
    ).toHaveAttribute('href', expect.stringContaining('Rens'));

    await user.click(within(menu).getByRole('menuitemcheckbox', { name: /Jump Drive Range/ }));
    expect(useJumpDriveRange.getState().originId).toBe(RENS);
  });

  it('opens the note editor from Add note, on desktop too', async () => {
    render(<SystemSlideOver {...props} />, { wrapper: MemoryRouter });
    const { user, menu } = await openMore();
    await user.click(within(menu).getByRole('menuitem', { name: 'Add note' }));

    const field = await screen.findByRole('textbox', { name: 'Your note on Rens' });
    await user.type(field, 'bubbled');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(useSystemNotes.getState().value[RENS]?.text).toBe('bubbled'));
  });

  it('leaves the note out once there is one, since the note itself has Edit', async () => {
    await useSystemNotes.getState().setValue({ [RENS]: { text: 'camp', updatedAt: 1 } });
    render(<SystemDrawer {...props} />, { wrapper: MemoryRouter });
    const { menu } = await openMore();
    expect(within(menu).queryByRole('menuitem', { name: /note/ })).toBeNull();
    expect(within(menu).getByRole('menuitemcheckbox', { name: /Jump Drive Range/ })).toBeVisible();
  });
});
