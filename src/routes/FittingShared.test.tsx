import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { configureClipboard } from '@/lib/clipboard';
import { encodeFittingShare } from '@/engine/fittings/fittingShare';
import { fittingToShareInput } from '@/engine/fittings/shareMapper';
import type { Fitting, FittingStats } from '@/engine/fittings/types';
import { FittingShared, FittingShareView } from './FittingShared';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';

const sde = vi.hoisted(() => ({
  loadSkills: vi.fn(async () => [{ typeID: 3300, name: 'Gunnery' }]),
}));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => ({
    '587': { name: 'Rifter', groupID: 25, volume: 0 },
    '484': { name: '125mm Gatling AutoCannon I', groupID: 55, volume: 5 },
    '34': { name: 'Tritanium', groupID: 18, volume: 0.01 },
  }),
  loadSkills: sde.loadSkills,
  loadShipTree: async () => ({ ships: [] }),
}));
const fromText = vi.hoisted(() => ({
  fittingShareCodeFromText: vi.fn<(text: string) => Promise<string | null>>(async () => null),
}));
vi.mock('@/features/fittings/fittingShareCodeFromText', () => fromText);
vi.mock('@/features/fittings/fittingPrice', () => ({ loadFittingPrice: async () => null }));
const computeFittingStats = vi.fn(async (): Promise<FittingStats> => {
  throw new Error('no dogma engine in tests');
});
vi.mock('@/features/fittings/dogmaFittingEngine', () => ({
  readyDogmaEngine: () => null,
  subscribeDogmaEngine: () => () => {},
  computeFittingStats: () => computeFittingStats(),
}));

const RIFTER: Fitting = {
  name: 'Rifter',
  shipTypeId: 587,
  modules: [{ slot: 'high', slotIndex: 0, typeId: 484, state: 'active' }],
  drones: [],
  cargo: [],
};

const originalTz = process.env.TZ;
let clipboardText: string | null;

beforeEach(async () => {
  clipboardText = null;
  configureClipboard((text) => {
    clipboardText = text;
    return Promise.resolve();
  });
  await db.characters.clear();
  computeFittingStats.mockClear();
  sde.loadSkills.mockClear();
  sde.loadSkills.mockImplementation(async () => [{ typeID: 3300, name: 'Gunnery' }]);
});

afterEach(() => {
  process.env.TZ = originalTz;
  useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: true });
  configureClipboard(null);
});

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route path="/share/fitting" element={<FittingShared />} />
        <Route path="/ships/fittings/edit" element={<div>fittings editor</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('FittingShared', () => {
  it('shows an invalid-link message with no code', async () => {
    renderAt('/share/fitting');
    expect(await screen.findByText("This link isn't valid")).toBeInTheDocument();
  });

  it('shows an invalid-link message when the code does not decode', async () => {
    renderAt('/share/fitting?f=garbage');
    expect(await screen.findByText("This link isn't valid")).toBeInTheDocument();
  });

  it('renders the read-only view at All V with no session, and Copy Fitting writes the fit as text', async () => {
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);

    expect(
      await screen.findByText('Shown with all skills at V. Log in to see it with your skills.')
    ).toBeInTheDocument();
    expect(await screen.findByText('125mm Gatling AutoCannon I')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /125mm Gatling AutoCannon I/ })
    ).toBeInTheDocument();
    await waitFor(() => expect(computeFittingStats).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Neocom Desk' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Choose permissions/ })).toBeInTheDocument();
    const header = screen.getByRole('link', { name: 'Neocom Desk' }).closest('header')!;
    expect(within(header).getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Copy Fitting' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open in Neocom Desk' })).not.toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Copy Fitting' }));
    expect(clipboardText).toContain('[Rifter, Rifter]');
    expect(clipboardText).toContain('125mm Gatling AutoCannon I');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/copied/i));
  });

  it("shows a Share Link expiry on the pilot's Time format clock", async () => {
    process.env.TZ = 'Pacific/Auckland';
    useTimeFormat.setState({ value: 'eve', hydrated: true });
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    if (!encoded.ok) throw new Error('encode failed');
    const expiresAt = Date.UTC(2026, 9, 15, 23, 30);
    render(
      <MemoryRouter>
        <FittingShareView code={encoded.payload} expiresAt={expiresAt} />
      </MemoryRouter>
    );
    expect(await screen.findByText(formatDateOnly(new Date(expiresAt), 'UTC'))).toBeInTheDocument();
  });

  it('announces a failed copy', async () => {
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    if (!encoded.ok) throw new Error('encode failed');
    configureClipboard(() => Promise.reject(new Error('denied')));
    renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Copy Fitting' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/couldn't copy/i));
  });

  it('redirects into the editor instead, for a visitor who already has a Character, without computing stats first', async () => {
    await db.characters.put({
      characterId: 1,
      name: 'Existing Pilot',
      ownerHash: 'owner-hash-0',
      addedAt: 1,
    });
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);

    expect(await screen.findByText('fittings editor')).toBeInTheDocument();
    expect(computeFittingStats).not.toHaveBeenCalled();
  });

  it('shows a load-failed message when resolving the share code throws', async () => {
    sde.loadSkills.mockRejectedValueOnce(new Error('sde fetch failed'));
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);

    expect(await screen.findByText('Could not load this fitting')).toBeInTheDocument();
  });

  it('offers Retry on a load failure, and says to connect once when offline', async () => {
    sde.loadSkills.mockRejectedValueOnce(new Error('sde fetch failed'));
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
      if (!encoded.ok) throw new Error('encode failed');

      renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);

      expect(await screen.findByText(/Connect once, then try again/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('125mm Gatling AutoCannon I')).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, 'onLine');
    }
  });

  it('names the hull above the Ring and lists cargo in the module list', async () => {
    const encoded = await encodeFittingShare(
      fittingToShareInput({ ...RIFTER, cargo: [{ typeId: 34, quantity: 500 }] })
    );
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    renderAt(`/share/fitting?f=${encodeURIComponent(encoded.payload)}`);

    expect(await screen.findByRole('heading', { level: 2, name: 'Rifter' })).toBeInTheDocument();
    expect((await screen.findByText('Tritanium')).closest('li')).toHaveTextContent(
      'Tritanium x500'
    );
  });

  it('opens a fit given as text (?fit=, e.g. ship DNA) on its Fitting Share Code', async () => {
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    if (!encoded.ok) throw new Error('encode failed');
    fromText.fittingShareCodeFromText.mockResolvedValueOnce(encoded.payload);

    renderAt(`/share/fitting?fit=${encodeURIComponent('587:484;1::')}`);

    expect(await screen.findByRole('heading', { level: 2, name: 'Rifter' })).toBeInTheDocument();
    expect(fromText.fittingShareCodeFromText).toHaveBeenCalledWith('587:484;1::');
    expect(screen.getByTestId('location')).toHaveTextContent(
      `/share/fitting?${new URLSearchParams({ f: encoded.payload }).toString()}`
    );
  });

  it('shows an invalid-link message when ?fit= is not a fit', async () => {
    fromText.fittingShareCodeFromText.mockResolvedValueOnce(null);
    renderAt('/share/fitting?fit=hello');
    expect(await screen.findByText("This link isn't valid")).toBeInTheDocument();
  });

  it('offers Retry when ?fit= could not be read', async () => {
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    if (!encoded.ok) throw new Error('encode failed');
    fromText.fittingShareCodeFromText
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(encoded.payload);
    renderAt('/share/fitting?fit=587%3A484%3B1%3A%3A');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Rifter' })).toBeInTheDocument();
  });

  it('takes a visitor with a Character from ?fit= into the editor', async () => {
    await db.characters.put({
      characterId: 1,
      name: 'Existing Pilot',
      ownerHash: 'owner-hash-0',
      addedAt: 1,
    });
    const encoded = await encodeFittingShare(fittingToShareInput(RIFTER));
    if (!encoded.ok) throw new Error('encode failed');
    fromText.fittingShareCodeFromText.mockResolvedValueOnce(encoded.payload);

    renderAt('/share/fitting?fit=587%3A484%3B1%3A%3A');

    expect(await screen.findByText('fittings editor')).toBeInTheDocument();
  });
});
