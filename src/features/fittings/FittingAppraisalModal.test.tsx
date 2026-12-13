import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { Appraisal, AppraisalRow } from '@/engine/market/appraisal';
import { subtractOwned } from '@/engine/market/appraisalOwned';
import { ESI_REGISTRY } from '@/esi/registry';
import { db } from '@/db';
import { seedGrant } from '@/test/seed';
import { stubViewport } from '@/test/viewport';
import { DESKTOP_QUERY } from '@/lib/useIsDesktop';
import { TRADE_HUBS } from '@/market/hubs';
import { useActiveCharacter } from '@/stores/activeCharacter';
import {
  DEFAULT_APPRAISAL_OWNED_PREF,
  useAppraisalOwnedPref,
} from '@/features/market/appraisalOwnedPref';
import { FittingAppraisalModal } from './FittingAppraisalModal';

const loadAllCharactersAssets = vi.hoisted(() => vi.fn());
vi.mock('@/features/assets/assets', () => ({ loadAllCharactersAssets }));

function row(typeId: number, name: string, quantity: number, sellEach: number | null) {
  return {
    typeId,
    name,
    quantity,
    buyEach: null,
    sellEach,
    buyTotal: null,
    sellTotal: sellEach === null ? null : sellEach * quantity,
    volume: 1,
  } satisfies AppraisalRow;
}

const ROWS = [row(1, 'Alpha Module', 4, 100), row(2, 'Beta Module', 2, 1000)];
const PRICE = {
  rows: ROWS,
  items: ROWS.map(({ typeId, name, quantity }) => ({ typeId, name, quantity })),
  totals: { sell: 2400 },
} as unknown as Appraisal;

function asset(typeId: number, quantity: number, locationId: number) {
  return {
    item_id: typeId,
    type_id: typeId,
    quantity,
    location_id: locationId,
    location_type: 'station',
    location_flag: 'Hangar',
  };
}

function renderModal() {
  return render(
    <MemoryRouter>
      <FittingAppraisalModal open onClose={() => undefined} price={PRICE} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  stubViewport(DESKTOP_QUERY);
  useAppraisalOwnedPref.setState({ value: DEFAULT_APPRAISAL_OWNED_PREF, hydrated: true });
  useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
});

afterEach(async () => {
  cleanup();
  await db.tokens.clear();
});

describe('FittingAppraisalModal owned stock', () => {
  it('shows Owned and a To buy total, needed rows first', async () => {
    await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        {
          characterId: 1,
          name: 'A',
          truncated: false,
          assets: [asset(1, 4, TRADE_HUBS[0].stationId), asset(2, 1, TRADE_HUBS[0].stationId)],
        },
      ],
      skipped: [],
    });
    renderModal();
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('To buy');
    const bodyRows = dialog.getAllByRole('row').slice(1);
    expect(bodyRows[0]).toHaveTextContent('Beta Module');
    expect(bodyRows[1]).toHaveTextContent('Alpha Module');
    const expected = subtractOwned(
      ROWS,
      new Map([
        [1, 4],
        [2, 1],
      ])
    ).reduce((sum, r) => sum + (r.sellEach ?? 0) * r.need, 0);
    expect(expected).toBe(1000);
    expect(dialog.getByText('To buy').nextSibling).toHaveTextContent('1,000');
    expect(dialog.getByRole('columnheader', { name: 'Owned' })).toBeInTheDocument();
    expect(dialog.queryByRole('columnheader', { name: 'Need' })).not.toBeInTheDocument();
    expect(dialog.getByText(/Owned counted at: /)).toBeInTheDocument();
  });

  it('shows the reason line and no extra columns without the assets permission', async () => {
    await seedGrant(1, []);
    renderModal();
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/Owned stock needs/)).toBeInTheDocument();
    expect(dialog.queryByText('To buy')).not.toBeInTheDocument();
    expect(dialog.queryByRole('columnheader', { name: 'Need' })).not.toBeInTheDocument();
  });

  it('counts stock anywhere when the shared preference says so, and marks a partial To buy', async () => {
    await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
    useAppraisalOwnedPref.setState({
      value: { ...DEFAULT_APPRAISAL_OWNED_PREF, everywhere: true },
      hydrated: true,
    });
    loadAllCharactersAssets.mockResolvedValue({
      entries: [{ characterId: 1, name: 'A', truncated: false, assets: [asset(1, 4, 99)] }],
      skipped: [],
    });
    const unpricedRows = [row(1, 'Alpha Module', 4, 100), row(2, 'Beta Module', 2, null)];
    render(
      <MemoryRouter>
        <FittingAppraisalModal
          open
          onClose={() => undefined}
          price={{ ...PRICE, rows: unpricedRows } as unknown as Appraisal}
        />
      </MemoryRouter>
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('To buy (priced items only)')).toBeInTheDocument();
    expect(dialog.getByText(/Owned counted at: any location/)).toBeInTheDocument();
  });
});

describe('FittingAppraisalModal owned choice and actions', () => {
  const hubId = TRADE_HUBS[0].stationId;
  const ship = { ...asset(587, 1, hubId), item_id: 500 };
  const fitted = {
    item_id: 501,
    type_id: 2,
    quantity: 2,
    location_id: 500,
    location_type: 'item',
    location_flag: 'Cargo',
  };

  async function renderWithShip() {
    await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        {
          characterId: 1,
          name: 'A',
          truncated: false,
          assets: [ship, asset(1, 1, hubId), fitted],
        },
      ],
      skipped: [],
    });
    renderModal();
    const user = userEvent.setup();
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('To buy');
    return { user, dialog };
  }

  it('counts what ships hold once chosen, and remembers it', async () => {
    const { user, dialog } = await renderWithShip();
    expect(dialog.getByText('To buy').nextSibling).toHaveTextContent('2,300');
    await user.click(dialog.getByRole('combobox', { name: 'Owned' }));
    await user.click(await screen.findByRole('option', { name: 'Include items on ships' }));
    expect(dialog.getByText('To buy').nextSibling).toHaveTextContent('300');
    expect(dialog.getAllByText('incl. 2 on ships').length).toBeGreaterThan(0);
    expect(useAppraisalOwnedPref.getState().value).toMatchObject({
      enabled: true,
      includeShips: true,
    });
  });

  it('hides Owned, To buy and Copy missing', async () => {
    const { user, dialog } = await renderWithShip();
    await user.click(dialog.getByRole('combobox', { name: 'Owned' }));
    await user.click(await screen.findByRole('option', { name: 'Hide' }));
    expect(dialog.queryByText('To buy')).not.toBeInTheDocument();
    expect(dialog.queryByRole('columnheader', { name: 'Owned' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'More copy options' })).not.toBeInTheDocument();
    expect(useAppraisalOwnedPref.getState().value.enabled).toBe(false);
  });

  it('turns on subtraction for Appraisal when opening the list there', async () => {
    const { user, dialog } = await renderWithShip();
    await user.click(dialog.getByRole('button', { name: 'Open in Appraisal' }));
    expect(useAppraisalOwnedPref.getState().value).toMatchObject({
      enabled: true,
      includeShips: false,
    });
  });

  it('says so, and claims nothing is Owned, when assets cannot be read', async () => {
    await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
    loadAllCharactersAssets.mockRejectedValue(new Error('offline'));
    renderModal();
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText("Couldn't read your assets.")).toBeInTheDocument();
    expect(dialog.queryByText('To buy')).not.toBeInTheDocument();
  });

  it('copies only what is missing', async () => {
    const { user, dialog } = await renderWithShip();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(dialog.getByRole('button', { name: 'More copy options' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Copy missing only' }));
    expect(writeText).toHaveBeenCalledWith('Alpha Module 3\nBeta Module 2');
  });
});
