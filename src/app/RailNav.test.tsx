import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { useCommandPalette } from '@/features/commandPalette/store';
import { DEFAULT_MOBILE_TABS, useMobileTabs } from '@/lib/mobileTabs';
import { claimSessionHint, hintSeenCount, resetSessionHints, useHintCounts } from '@/lib/hintFlags';
import { useHiddenNav, useNavColors, useRecentNav } from './navPreferences';
import { Layout } from './Layout';
import { useSrpNavVisible } from '@/features/corp/srp/useSrpNavVisible';

vi.mock('@/features/corp/useCorpAccess', () => ({ useCorpAccess: vi.fn() }));
vi.mocked(useCorpAccess).mockReturnValue({
  state: 'none',
  capabilities: NO_CORP_CAPABILITIES,
  missingScopes: [],
  roles: [],
  readFailed: false,
  retry: () => {},
});

vi.mock('@/features/corp/srp/useSrpNavVisible', () => ({ useSrpNavVisible: vi.fn() }));

import { IDLE_SYNC_STATUS } from '@/sync/statusFixtures';
import { stubViewport } from '@/test/viewport';
vi.mock('@/sync', () => ({
  getSyncStatus: () => IDLE_SYNC_STATUS,
  subscribeSyncStatus: () => () => {},
}));
vi.mock('./routeWarm', () => ({ warmRoute: vi.fn() }));
vi.mock('./syncStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./syncStatus')>()),
  isSyncConfigured: () => false,
}));
vi.mock('@/features/commandPalette/CommandPaletteHost', () => ({
  CommandPaletteHost: () => null,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<div>page</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

const rail = () => screen.getByRole('navigation', { name: 'Main navigation' });

function setPhone(phone: boolean) {
  stubViewport((query) => query === '(min-width: 48rem)' && !phone);
}

beforeEach(async () => {
  vi.mocked(useCorpAccess).mockReturnValue({
    state: 'none',
    capabilities: NO_CORP_CAPABILITIES,
    missingScopes: [],
    roles: [],
    readFailed: false,
    retry: () => {},
  });
  vi.mocked(useSrpNavVisible).mockReturnValue(false);
  setPhone(false);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  useMobileTabs.setState({ value: DEFAULT_MOBILE_TABS, hydrated: true });
  useHiddenNav.setState({ value: [], hydrated: true });
  useNavColors.setState({ value: {}, hydrated: true });
  useRecentNav.setState({ value: [], hydrated: true });
  useCommandPalette.setState({ open: false });
  useHintCounts.setState({ value: {}, hydrated: true });
  resetSessionHints();
  await db.settings.clear();
});

describe('the rail', () => {
  it('draws a Corporation group of the permitted Corp pages, with Moons open on /corp/moons', async () => {
    vi.mocked(useCorpAccess).mockReturnValue({
      state: 'ready',
      capabilities: { ...NO_CORP_CAPABILITIES, canReadWallet: true },
      missingScopes: [],
      roles: ['Junior_Accountant'],
      readFailed: false,
      retry: () => {},
    });
    await db.characters.put({
      characterId: 42,
      name: 'Pilot',
      ownerHash: 'h',
      addedAt: 0,
      corporationId: 98000001,
    });
    useActiveCharacter.setState({ activeCharacterId: 42, hydrated: true });
    renderAt('/corp/moons');

    const group = await within(rail()).findByRole('group', { name: 'Corporation' });
    const names = within(group)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names).toEqual(expect.arrayContaining(['Corp Board', 'Corp Wallet', 'Moons']));
    expect(names).not.toContain('Corp Assets');
    expect(names).not.toContain('Members');
    expect(within(group).getByRole('link', { name: 'Late notices' })).toBeInTheDocument();
  });

  it('marks only Corp Wallet current on /corp/wallet, not Corp Board above it', async () => {
    vi.mocked(useCorpAccess).mockReturnValue({
      state: 'ready',
      capabilities: { ...NO_CORP_CAPABILITIES, canReadWallet: true },
      missingScopes: [],
      roles: ['Junior_Accountant'],
      readFailed: false,
      retry: () => {},
    });
    await db.characters.put({
      characterId: 42,
      name: 'Pilot',
      ownerHash: 'h',
      addedAt: 0,
      corporationId: 98000001,
    });
    useActiveCharacter.setState({ activeCharacterId: 42, hydrated: true });
    renderAt('/corp/wallet');

    const group = await within(rail()).findByRole('group', { name: 'Corporation' });
    expect(within(group).getByRole('link', { name: 'Corp Wallet' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(group).getByRole('link', { name: 'Corp Board' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('draws no Corporation group, heading included, without Corp Access', () => {
    renderAt('/overview');
    expect(screen.queryByText('Corporation')).not.toBeInTheDocument();
  });

  it("lists LP Store among Wallet's views, current on a store's page (#3527)", () => {
    renderAt('/wallet/lp-store/1000125');

    const views = within(rail()).getByRole('list', { name: 'Wallet' });
    expect(within(views).getByRole('link', { name: 'LP Store' })).toHaveAttribute(
      'href',
      '/wallet/lp-store'
    );
    expect(within(views).getByRole('link', { name: 'Balance' })).toBeInTheDocument();
  });

  function stubRailGeometry(isBelow: (el: Element) => boolean) {
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    const geometry = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.tagName === 'NAV') return rect(0, 100);
        return isBelow(this) ? rect(300, 320) : rect(10, 20);
      });
    const scrolled = vi.fn();
    Element.prototype.scrollBy = scrolled;
    const restore = () => {
      geometry.mockRestore();
      delete (Element.prototype as Partial<Element>).scrollBy;
    };
    return { scrolled, restore };
  }

  it('scrolls the rail itself to the current view, so the first Tab still reaches the skip link', () => {
    const { scrolled, restore } = stubRailGeometry((el) => el.textContent === 'LP Store');
    try {
      renderAt('/wallet/lp-store/1000125');
      expect(scrolled).toHaveBeenCalledWith({ top: 220 });
      expect(scrolled.mock.contexts).toContain(rail());
    } finally {
      restore();
    }
  });

  it('keeps the current view in sight while the rail fills in, until the pilot touches it', async () => {
    const { scrolled, restore } = stubRailGeometry(
      (el) => el.getAttribute('aria-current') === 'page'
    );
    try {
      renderAt('/wallet/journal');
      scrolled.mockClear();
      act(() => void rail().append(document.createElement('div')));
      await waitFor(() => expect(scrolled).toHaveBeenCalledWith({ top: 220 }));

      rail().dispatchEvent(new Event('pointerdown'));
      scrolled.mockClear();
      await act(async () => void rail().append(document.createElement('div')));
      expect(scrolled).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it("opens the current page's views and leaves the others closed", () => {
    renderAt('/market/appraisal');

    const views = within(rail()).getByRole('list', { name: 'Market' });
    expect(within(views).getByRole('link', { name: 'Appraisal' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(views).queryByRole('link', { name: 'LP Store' })).not.toBeInTheDocument();
    expect(within(rail()).queryByRole('list', { name: 'Industry' })).not.toBeInTheDocument();
    expect(within(rail()).getByRole('button', { name: /^Industry views/ })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('lists SRP under Overview for a pilot whose corp has SRP on, and not in the Corporation group', async () => {
    vi.mocked(useSrpNavVisible).mockReturnValue(true);
    renderAt('/srp');
    const views = within(rail()).getByRole('list', { name: 'Overview' });
    expect(within(views).getByRole('link', { name: 'SRP' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(rail()).queryByRole('group', { name: 'Corporation' })).not.toBeInTheDocument();
  });

  it('leaves SRP off the Overview views, hidden rather than dimmed, while the corp has SRP off', () => {
    renderAt('/clones');
    const views = within(rail()).getByRole('list', { name: 'Overview' });
    expect(within(views).queryByRole('link', { name: 'SRP' })).not.toBeInTheDocument();
  });

  it('keeps Overview current on one of its own views', () => {
    renderAt('/clones');
    expect(within(rail()).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('lights Build Plans on a Build Group', () => {
    renderAt('/industry/groups/g1');
    const views = within(rail()).getByRole('list', { name: 'Industry' });
    expect(within(views).getByRole('link', { name: 'Build Plans' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('lists only the SRP tabs an officer can see under Corp SRP', async () => {
    vi.mocked(useCorpAccess).mockReturnValue({
      state: 'ready',
      capabilities: { ...NO_CORP_CAPABILITIES, canManageSrp: true, canConfigureSrp: true },
      missingScopes: [],
      roles: ['Director'],
      readFailed: false,
      retry: () => {},
    });
    await db.characters.put({
      characterId: 42,
      name: 'Pilot',
      ownerHash: 'h',
      addedAt: 0,
      corporationId: 98000001,
    });
    useActiveCharacter.setState({ activeCharacterId: 42, hydrated: true });
    vi.mocked(useSrpNavVisible).mockReturnValue(true);
    renderAt('/corp/srp/queue');
    const views = await within(rail()).findByRole('list', { name: 'SRP' });
    expect(
      within(views)
        .getAllByRole('link')
        .map((link) => link.textContent)
    ).toEqual(['Queue', 'Settings']);
  });

  it('opens a sub-view’s page even where its path does not nest under it', () => {
    renderAt('/clones');
    expect(within(rail()).getByRole('list', { name: 'Overview' })).toBeInTheDocument();
  });

  it('opens another page to look inside, and closes it again on arriving somewhere', async () => {
    const user = userEvent.setup();
    renderAt('/market/appraisal');

    await user.click(within(rail()).getByRole('button', { name: /^Industry views/ }));
    const industry = within(rail()).getByRole('list', { name: 'Industry' });
    expect(within(rail()).queryByRole('list', { name: 'Market' })).not.toBeInTheDocument();

    await user.click(within(rail()).getByRole('link', { name: 'Wallet' }));
    expect(industry).not.toBeInTheDocument();
    expect(within(rail()).getByRole('list', { name: 'Wallet' })).toBeInTheDocument();
  });

  it('opens the command palette from the Go to button, which shows the chord', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    const goTo = screen.getByRole('button', { name: /go to/i });
    expect(goTo).toHaveTextContent(/ctrl k|⌘k/i);
    await user.click(goTo);
    expect(useCommandPalette.getState().open).toBe(true);
  });

  it('tags Go to as New until the palette is first opened, then never again', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt('/overview');
    const goTo = screen.getByRole('button', { name: /go to/i });
    expect(goTo).toHaveTextContent('New');

    await user.click(goTo);
    expect(goTo).not.toHaveTextContent('New');
    expect(hintSeenCount(useHintCounts.getState().value, 'goTo')).toBe(1);

    unmount();
    resetSessionHints();
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New');
  });

  it('clears the New tag when the chord opens the palette instead', async () => {
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).toHaveTextContent('New');
    act(() => useCommandPalette.getState().show());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New')
    );
  });

  it('leaves the New tag off a phone and off a session that already showed it', () => {
    setPhone(true);
    const { unmount } = renderAt('/overview');
    expect(useHintCounts.getState().value).toEqual({});
    unmount();

    setPhone(false);
    expect(claimSessionHint('goTo:x')).toBe(true);
    renderAt('/overview');
    expect(screen.getByRole('button', { name: /go to/i })).not.toHaveTextContent('New');
  });

  it('leaves out what the pilot hid, unless it is where they are', () => {
    useHiddenNav.setState({ value: ['/mining', '/planetary-industry', '/market/hauling'] });
    renderAt('/planetary-industry');

    expect(within(rail()).queryByRole('link', { name: 'Mining' })).not.toBeInTheDocument();
    expect(within(rail()).getByRole('link', { name: 'PI' })).toBeInTheDocument();
    expect(within(rail()).queryByRole('button', { name: /more page/ })).not.toBeInTheDocument();
  });

  it('groups the rail’s pages under their labels', () => {
    renderAt('/overview');

    const economy = within(rail()).getByRole('group', { name: /economy/i });
    expect(within(economy).getByRole('link', { name: 'Market' })).toBeInTheDocument();
  });

  it('leaves a hidden list’s pages off the rail, with no "more pages" row', () => {
    useHiddenNav.setState({ value: ['/mining', '/planetary-industry', '/contracts', '/mail'] });
    renderAt('/overview');

    for (const name of ['Mining', 'PI', 'Contracts', 'Mail']) {
      expect(within(rail()).queryByRole('link', { name })).not.toBeInTheDocument();
    }
    for (const name of ['Skills', 'Industry', 'Ships', 'Market', 'Assets', 'Wallet', 'Travel']) {
      expect(within(rail()).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(rail()).queryByRole('button', { name: /more pages/ })).not.toBeInTheDocument();
  });

  it('shows every page on the rail by default', () => {
    useHiddenNav.setState({ value: useHiddenNav.getInitialState().value });
    renderAt('/overview');

    for (const name of ['Mining', 'PI', 'Contracts', 'Mail', 'Skills', 'Market', 'Travel']) {
      expect(within(rail()).getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('hides and shows pages from the rail editor, and never offers to hide Corporation or Settings', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    const mining = within(rail()).getByRole('button', { name: 'Show Mining in navigation' });
    expect(mining).toHaveAttribute('aria-pressed', 'true');
    await user.click(mining);
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual(['/mining']));
    expect(
      within(rail()).getByRole('button', { name: 'Show Mining in navigation' })
    ).toHaveAttribute('aria-pressed', 'false');
    const miningLink = within(rail()).getByRole('link', { name: /mining/i });
    expect(miningLink).toHaveClass('line-through');
    expect(miningLink.className).not.toMatch(/opacity-/);
    expect(miningLink.parentElement?.className).not.toMatch(/opacity-/);
    await user.click(within(rail()).getByRole('button', { name: 'Show Mining in navigation' }));
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual([]));
    expect(
      screen.queryByRole('button', { name: 'Show Settings in navigation' })
    ).not.toBeInTheDocument();

    await user.click(within(rail()).getByRole('button', { name: 'Done' }));
    expect(
      within(rail()).queryByRole('button', { name: 'Show Overview in navigation' })
    ).not.toBeInTheDocument();
  });

  it('colors a page icon from the rail editor, and only while the page is not the current one', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await user.click(within(rail()).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'Teal' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({ '/mining': 'teal' }));
    await user.keyboard('{Escape}');

    const icon = (name: string) => within(rail()).getByRole('link', { name }).querySelector('svg');
    expect(icon('Mining')).toHaveClass('text-kind-planet-extraction');
    expect(icon('Skills')).not.toHaveClass('text-kind-planet-extraction');

    await user.click(within(rail()).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'No color' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({}));
  });

  it('keeps the current page on its accent, whatever color it was given', async () => {
    useNavColors.setState({ value: { '/overview': 'pink' }, hydrated: true });
    renderAt('/overview');
    const link = within(rail()).getByRole('link', { name: 'Overview' });
    expect(link.querySelector('svg')).not.toHaveClass('text-kind-contract-expiry');
  });

  it('hands focus to Done after Customize and back after Done, rather than dropping it to the page', async () => {
    const user = userEvent.setup();
    renderAt('/overview');

    await user.click(within(rail()).getByRole('button', { name: 'Customize' }));
    await waitFor(() => expect(within(rail()).getByRole('button', { name: 'Done' })).toHaveFocus());
    await user.click(within(rail()).getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(within(rail()).getByRole('button', { name: 'Customize' })).toHaveFocus()
    );
  });
});

describe('the More sheet', () => {
  async function openSheet() {
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    return { user, sheet: screen.getByRole('dialog', { name: 'More' }) };
  }

  it('lists pages as tiles, not their views', async () => {
    setPhone(true);
    renderAt('/overview');
    const { sheet } = await openSheet();

    expect(within(sheet).getByRole('link', { name: 'Wallet' })).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'Travel' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('link', { name: 'Appraisal' })).not.toBeInTheDocument();
  });

  it('leaves hidden pages out of the sheet, with no fold row', async () => {
    setPhone(true);
    useHiddenNav.setState({ value: ['/mining', '/calendar'] });
    renderAt('/overview');
    const { sheet } = await openSheet();

    expect(within(sheet).queryByRole('link', { name: 'Mining' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: /hidden:/ })).not.toBeInTheDocument();
  });

  it('shows recent views other than the current one', async () => {
    setPhone(true);
    useRecentNav.setState({ value: ['/overview', '/market/appraisal', '/travel/pilot'] });
    renderAt('/overview');
    const { sheet } = await openSheet();

    const recent = within(sheet).getByRole('region', { name: 'Recent' });
    expect(within(recent).getByRole('link', { name: /Market › Appraisal/ })).toHaveAttribute(
      'href',
      '/market/appraisal'
    );
    expect(within(recent).queryByRole('link', { name: /^Overview$/ })).not.toBeInTheDocument();
  });

  it('closes itself and opens the command palette from its search field', async () => {
    setPhone(true);
    renderAt('/overview');
    const { user, sheet } = await openSheet();

    await user.click(within(sheet).getByRole('button', { name: /search pages, items, pilots/i }));
    await waitFor(() => expect(useCommandPalette.getState().open).toBe(true));
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });
});

describe('the Recent row', () => {
  it('records each view visited', async () => {
    renderAt('/market/appraisal');
    await waitFor(() => expect(useRecentNav.getState().value[0]).toBe('/market/appraisal'));
  });

  it('keeps the stored history when the first visit lands before the store has loaded', async () => {
    await db.settings.put({ key: 'navRecent', value: ['/travel/pilot', '/assets'] });
    useRecentNav.setState({ value: [], hydrated: false });
    renderAt('/market/appraisal');
    await waitFor(() =>
      expect(useRecentNav.getState().value).toEqual([
        '/market/appraisal',
        '/travel/pilot',
        '/assets',
      ])
    );
  });
});

describe('the More sheet editor', () => {
  it('colors a page from the sheet', async () => {
    setPhone(true);
    renderAt('/overview');
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    await user.click(within(sheet).getByRole('button', { name: /hide or color pages/i }));

    await user.click(within(sheet).getByRole('button', { name: 'Color for Mining' }));
    await user.click(await screen.findByRole('radio', { name: 'Pink' }));
    await waitFor(() => expect(useNavColors.getState().value).toEqual({ '/mining': 'pink' }));
  });

  it('hides and shows pages on a phone too', async () => {
    setPhone(true);
    renderAt('/overview');
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    await user.click(within(nav).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });

    await user.click(within(sheet).getByRole('button', { name: /hide or color pages/i }));
    await user.click(within(sheet).getByRole('button', { name: 'Show Mining in navigation' }));
    await waitFor(() => expect(useHiddenNav.getState().value).toEqual(['/mining']));
    const tile = within(sheet).getByRole('link', { name: /mining/i }).parentElement!;
    expect(tile.className).not.toMatch(/opacity-/);
    expect(tile.querySelector(':scope > svg')).toBeNull();
  });
});
