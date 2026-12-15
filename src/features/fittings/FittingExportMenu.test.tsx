import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { configureClipboard } from '@/lib/clipboard';
import { ESI_REGISTRY } from '@/esi/registry';
import { useAppraisalOwnedPref } from '@/features/market/appraisalOwnedPref';
import { TRADE_HUBS } from '@/market/hubs';
import { seedGrant } from '@/test/seed';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import type { Fitting } from '@/engine/fittings/types';
import type { Appraisal } from '@/engine/market/appraisal';
import { createShareLink, existingShareLink } from '@/features/share/shareStore';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { FittingExportMenu } from './FittingExportMenu';
import { exportFitting } from './fittingExportText';

const loadAllCharactersAssets = vi.hoisted(() => vi.fn());
vi.mock('@/features/assets/assets', () => ({ loadAllCharactersAssets }));
vi.mock('@/features/share/shareStore', () => ({
  existingShareLink: vi.fn(() => null),
  createShareLink: vi.fn(async () => 'https://neocomdesk.com/s/k7m2xq'),
}));
vi.mock('@/app/syncStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/syncStatus')>()),
  isSyncConfigured: () => true,
}));

const download = vi.hoisted(() => vi.fn());
vi.mock('@/lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/download')>()),
  downloadTextFile: download,
}));

const NAMES: Record<number, string> = {
  587: 'Rifter',
  1: '200mm AutoCannon II',
  10: 'AIR Booster',
};

vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => ({
    '587': { name: 'Rifter' },
    '1': { name: '200mm AutoCannon II' },
  }),
}));

vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async (ids: number[]) =>
    new Map(ids.map((id) => [id, NAMES[id] ?? `Type #${id}`] as const)),
}));

const FITTING: Fitting = {
  name: 'Brawler',
  shipTypeId: 587,
  modules: [{ slot: 'high', slotIndex: 0, typeId: 1, state: 'active' }],
  drones: [],
  cargo: [],
};

const PRICE = { totals: { buy: 1000, sell: 2000, unpricedRows: 0 } } as Appraisal;

function LocationState() {
  const location = useLocation();
  const state = location.state as { appraiseText?: string; fitImportText?: string } | null;
  return (
    <p data-testid="at" data-text={state?.appraiseText} data-fit-import-text={state?.fitImportText}>
      {location.pathname}
    </p>
  );
}

function setup(price: Appraisal | null = PRICE) {
  const copied: string[] = [];
  configureClipboard(async (text) => {
    copied.push(text);
  });
  render(
    <MemoryRouter initialEntries={['/ships/fittings']}>
      <Routes>
        <Route
          path="/ships/fittings"
          element={<FittingExportMenu fitting={FITTING} price={price} />}
        />
        <Route path="*" element={<LocationState />} />
      </Routes>
    </MemoryRouter>
  );
  return copied;
}

async function choose(name: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Export' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function expectStatus(text: string) {
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(text));
}

beforeEach(() => {
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
});

afterEach(() => {
  configureClipboard(null);
  vi.mocked(createShareLink).mockReset();
  vi.mocked(existingShareLink).mockReset();
});

describe('FittingExportMenu', () => {
  it('leaves the permanent link to the address bar, and offers no in-game link', async () => {
    setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByRole('menuitem', { name: 'Copy Fitting' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Copy permanent link' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Copy in-game link' })).toBeNull();
  });

  it('builds a permanent link that decodes back to the Fitting', async () => {
    const url = new URL((await exportFitting('permanentLink', FITTING)) ?? '');
    expect(url.pathname.endsWith('/ships/fittings')).toBe(true);
    const decoded = await decodeFittingShare(url.searchParams.get('f') ?? '');
    expect(decoded.ok && decoded.value.hullTypeId).toBe(587);
  });

  it('keeps the whole implant set in the link, leaving the clone’s implants off the multibuy list', async () => {
    const seeded: Fitting = { ...FITTING, implantSet: { implants: [8, 9, 11], boosters: [10] } };
    const clone = [8, 9];

    const url = new URL((await exportFitting('permanentLink', seeded, clone)) ?? '');
    const decoded = await decodeFittingShare(url.searchParams.get('f') ?? '');
    expect(decoded.ok && decoded.value.implantSet).toEqual({
      implants: [8, 9, 11],
      boosters: [10],
    });

    const lines = ((await exportFitting('multibuy', seeded, clone)) ?? '').split('\n');
    expect(lines).toEqual(['Rifter\t1', '200mm AutoCannon II\t1', 'Type #11\t1', 'AIR Booster\t1']);
  });

  it('copies a short Share Link storing the Fitting Share Code', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    const copied = setup();
    await choose('Copy Share Link');
    await waitFor(() => expect(copied).toEqual(['https://neocomdesk.com/s/k7m2xq']));
    const call = vi.mocked(createShareLink).mock.calls[0][0];
    expect(call).toMatchObject({ type: 'fitting', characterId: 7 });
    expect(call.payload).toEqual({ v: 1, code: call.reuseKey });
    const decoded = await decodeFittingShare(call.reuseKey);
    expect(decoded.ok && decoded.value.hullTypeId).toBe(587);
    await expectStatus('Share Link copied — it works for 7 days');
  });

  it('copies a link already made for this fit without storing another', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    vi.mocked(existingShareLink).mockReturnValue('https://neocomdesk.com/s/made2e');
    const copied = setup();
    await choose('Copy Share Link');
    await waitFor(() => expect(copied).toEqual(['https://neocomdesk.com/s/made2e']));
    expect(createShareLink).not.toHaveBeenCalled();
  });

  it('copies the permanent link, and says so, when offline instead of waiting on the share store', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      const copied = setup();
      await choose('Copy Share Link');
      await waitFor(() => expect(copied).toHaveLength(1));
      expect(copied[0]).toContain('/share/fitting?f=');
      expect(createShareLink).not.toHaveBeenCalled();
      await expectStatus(
        'Offline: permanent link copied instead. The short Share Link needs a connection.'
      );
    } finally {
      Reflect.deleteProperty(navigator, 'onLine');
    }
  });

  it('copies the permanent link instead, and says so, when the Share Link could not be stored', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    vi.mocked(createShareLink).mockRejectedValueOnce(new Error('permission-denied'));
    const copied = setup();
    await choose('Copy Share Link');
    await expectStatus(
      "Couldn't make the short Share Link, so the permanent link was copied instead."
    );
    expect(copied).toHaveLength(1);
    expect(copied[0]).toContain('/share/fitting?f=');
  });

  it('copies the Fitting as EFT text and the multibuy list', async () => {
    const copied = setup();
    await choose('Copy Fitting');
    await waitFor(() => expect(copied).toHaveLength(1));
    expect(copied[0]).toBe('[Rifter, Brawler]\n200mm AutoCannon II');

    await choose('Copy multibuy list');
    await waitFor(() => expect(copied).toHaveLength(2));
    expect(copied[1]).toBe('Rifter\t1\n200mm AutoCannon II\t1');
  });

  it('shows the Jita price and hands the multibuy list to Appraisal', async () => {
    setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByText('Buy now at Jita: 2,000 ISK')).toBeInTheDocument();
    expect(screen.queryByText(/sell now/i)).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'Appraise in Market' }));
    const at = await screen.findByTestId('at');
    expect(at).toHaveTextContent('/market/appraisal');
    expect(at).toHaveAttribute('data-text', 'Rifter\t1\n200mm AutoCannon II\t1');
  });

  it('leaves fitted stock out of minus-owned once ships are included', async () => {
    useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
    await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
    useAppraisalOwnedPref.setState({
      value: { enabled: true, includeShips: true, stationId: null, everywhere: false },
      hydrated: true,
    });
    const station = {
      location_id: TRADE_HUBS[0].stationId,
      location_type: 'station',
      location_flag: 'Hangar',
    };
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        {
          characterId: 1,
          assets: [
            { item_id: 10, type_id: 999, quantity: 1, ...station },
            {
              item_id: 11,
              type_id: 1,
              quantity: 1,
              location_id: 10,
              location_type: 'item',
              location_flag: 'HiSlot0',
            },
          ],
        },
      ],
      skipped: [],
    });
    const copied = setup();
    await choose('Copy multibuy list, minus owned');
    await waitFor(() => expect(copied).toEqual(['Rifter\t1']));
  });

  it('hands its EFT text to Industry’s Fit Import, pre-filled', async () => {
    setup();
    await choose('Manufacture Plan');
    const at = await screen.findByTestId('at');
    expect(at).toHaveTextContent('/industry');
    expect(at).toHaveAttribute('data-fit-import-text', '[Rifter, Brawler]\n200mm AutoCannon II');
  });

  it('says pricing is in flight while the price loads', async () => {
    setup(null);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByText('Pricing…')).toBeInTheDocument();
  });
});

describe('FittingExportMenu — EVE XML', () => {
  it('downloads the fit as the game’s fittings XML, named after it', async () => {
    download.mockClear();
    setup();
    await choose('Download EVE XML');
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    const [filename, text, mime] = download.mock.calls[0] as [string, string, string];
    expect(filename).toBe('Brawler.xml');
    expect(text).toContain('<shipType value="Rifter"/>');
    expect(text).toContain('<hardware slot="hi slot 0" type="200mm AutoCannon II"/>');
    expect(mime).toMatch(/xml/);
    await expectStatus('Fitting XML downloaded');
  });
});
