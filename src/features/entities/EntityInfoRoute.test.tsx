import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import '@/i18n';

vi.mock('@/lib/zkillboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/zkillboard')>()),
  fetchPilotStats: vi.fn(async () => ({ kind: 'no-history' })),
  fetchPilotKillmails: vi.fn(async () => ({ ok: true, entries: [] })),
}));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: vi.fn(async () => ({ '3405': { groupID: 1028 } })),
  loadGroupCategories: vi.fn(async () => ({ '1028': 16 })),
}));
import { ESI_BASE_URL } from '@/esi/client';
import { db } from '@/db';
import { PublicInfoModal } from '@/components/PublicInfoModal';
import { usePublicInfoModalStore, openPublicInfoModal } from '@/stores/publicInfoModal';
import { useSkillDetailModalStore, openSkillDetailModal } from '@/stores/skillDetailModal';
import { openItemInfo, useItemInfoModalStore } from '@/stores/itemInfoModal';
import { usePlaceInfoModalStore } from '@/stores/placeInfoModal';
import { EntityInfoRoute } from './EntityInfoRoute';
import { useEntityInfoBack } from './useEntityInfoBack';
import { CharacterLink, FactionLink, PlaceLink, SkillLink, SystemLink } from './EntityLink';

const server = mswServer();
beforeEach(async () => {
  await db.esiCache.clear();
  usePublicInfoModalStore.setState({ request: null });
  useSkillDetailModalStore.setState({ request: null, staged: null });
  server.use(
    http.get(`${ESI_BASE_URL}/characters/:id`, () => HttpResponse.json({}, { status: 404 })),
    http.post(`${ESI_BASE_URL}/characters/affiliation`, () => HttpResponse.json([])),
    http.post(`${ESI_BASE_URL}/universe/names`, () => HttpResponse.json([]))
  );
});

const probe: {
  navigate: ReturnType<typeof useNavigate>;
  search: string;
  pathname: string;
  back: (() => void) | undefined;
} = {
  navigate: () => Promise.resolve(),
  back: undefined,
  search: '',
  pathname: '',
};
function Probe() {
  const navigate = useNavigate();
  const location = useLocation();
  const back = useEntityInfoBack();
  useEffect(() => {
    probe.back = back;
    probe.navigate = navigate;
    probe.search = location.search;
    probe.pathname = location.pathname;
  });
  return null;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <EntityInfoRoute />
      <PublicInfoModal />
      <Probe />
      <CharacterLink id={1}>Pilot One</CharacterLink>
      <SkillLink typeId={3300}>Gunnery</SkillLink>
      <SystemLink systemId={30000142}>Jita</SystemLink>
      <PlaceLink id={60003760}>Jita IV - Moon 4</PlaceLink>
    </MemoryRouter>
  );
}

describe('entity links', () => {
  it('a CharacterLink is an anchor to the current page with info set', () => {
    renderAt('/contracts?tab=a');
    expect(screen.getByRole('link', { name: 'Pilot One' })).toHaveAttribute(
      'href',
      '/contracts?tab=a&info=character-1'
    );
    expect(screen.getByRole('link', { name: 'Gunnery' })).toHaveAttribute(
      'href',
      '/contracts?tab=a&info=skill-3300'
    );
  });

  it('a SystemLink goes to Route Safety with the system as the destination', () => {
    renderAt('/contracts');
    const href = screen.getByRole('link', { name: 'Jita' }).getAttribute('href');
    expect(href).toContain('/route');
    expect(href).toContain('30000142');
  });
});

describe('EntityInfoRoute', () => {
  it('opens Public Info for ?info=character-1 on a cold URL', async () => {
    renderAt('/contacts?info=character-1');
    await screen.findByRole('dialog');
    expect(usePublicInfoModalStore.getState().request).toEqual({ kind: 'character', id: 1 });
  });

  it('a PlaceLink sets Place Info on the URL and the store; Back clears it', async () => {
    renderAt('/contacts');
    expect(screen.getByRole('link', { name: 'Jita IV - Moon 4' })).toHaveAttribute(
      'href',
      '/contacts?info=place-60003760'
    );
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() =>
      expect(usePlaceInfoModalStore.getState().request).toEqual({ id: 60003760 })
    );
    expect(usePublicInfoModalStore.getState().request).toBeNull();

    act(() => void probe.navigate(-1));
    await waitFor(() => expect(usePlaceInfoModalStore.getState().request).toBeNull());
  });

  it('a FactionLink opens a faction request through the URL, and Back clears it', async () => {
    render(
      <MemoryRouter initialEntries={['/contacts?tab=standings']}>
        <EntityInfoRoute />
        <Probe />
        <FactionLink id={500001}>Caldari State</FactionLink>
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Caldari State' });
    expect(link).toHaveAttribute('href', '/contacts?tab=standings&info=faction-500001');
    fireEvent.click(link);
    await waitFor(() =>
      expect(usePublicInfoModalStore.getState().request).toEqual({ kind: 'faction', id: 500001 })
    );
    act(() => void probe.navigate(-1));
    await waitFor(() => expect(usePublicInfoModalStore.getState().request).toBeNull());
    expect(probe.search).toBe('?tab=standings');
  });

  it('shows no modal without info', () => {
    renderAt('/contacts');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a link click opens the modal; Back closes it', async () => {
    renderAt('/contacts');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    expect(probe.search).toBe('?info=character-1');

    act(() => void probe.navigate(-1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(probe.search).toBe('');
  });

  it('closing a modal this app opened replaces the URL with the one without info', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');

    usePublicInfoModalStore.getState().close();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(probe.search).toBe('?tab=a');
  });

  it('closing keeps a param changed while the modal was open, rather than going Back past it', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    act(
      () =>
        void probe.navigate('/contacts?tab=b&info=character-1', {
          replace: true,
          state: { entityInfo: true },
        })
    );

    usePublicInfoModalStore.getState().close();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(probe.search).toBe('?tab=b');
  });

  it('closing a cold-opened modal replaces the URL without info and keeps other params', async () => {
    renderAt('/contacts?tab=a&info=character-1');
    await screen.findByRole('dialog');

    usePublicInfoModalStore.getState().close();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(probe.pathname).toBe('/contacts');
    expect(probe.search).toBe('?tab=a');
  });

  it('a programmatic open goes through the URL', async () => {
    renderAt('/contacts');
    act(() => openPublicInfoModal('corporation', 7));
    await screen.findByRole('dialog');
    expect(probe.search).toBe('?info=corporation-7');
  });

  it('a programmatic item open carries an owned item id through the URL', async () => {
    renderAt('/assets');
    act(() => openItemInfo(47408, 'Abyssal MWD', 1040000000001));
    await waitFor(() =>
      expect(useItemInfoModalStore.getState().request).toEqual({
        typeId: 47408,
        itemName: 'Abyssal MWD',
        itemId: 1040000000001,
      })
    );
    expect(probe.search).toBe('?info=type-47408-1040000000001');
    act(() => useItemInfoModalStore.getState().clear());
  });

  it('an item open of a skill type shows the skill instead, replacing the history entry', async () => {
    renderAt('/market');
    act(() => openItemInfo(3405, 'Advanced Infomorph Psychology'));
    await waitFor(() => expect(probe.search).toBe('?info=skill-3405'));
    await waitFor(() =>
      expect(useSkillDetailModalStore.getState().request).toEqual({
        typeID: 3405,
        planEntries: undefined,
      })
    );
    expect(useItemInfoModalStore.getState().request).toBeNull();
    act(() => useSkillDetailModalStore.getState().close());
    await waitFor(() => expect(probe.search).toBe(''));
    expect(probe.pathname).toBe('/market');
  });

  it('a programmatic skill open carries its plan entries alongside the URL', async () => {
    renderAt('/skills');
    const planEntries = [{ skillTypeID: 3300, targetLevel: 3 }];
    act(() => openSkillDetailModal(3315, { planEntries }));
    await waitFor(() =>
      expect(useSkillDetailModalStore.getState().request).toEqual({ typeID: 3315, planEntries })
    );
    expect(probe.search).toBe('?info=skill-3315');
  });

  it('a SkillLink click stages its plan entries for the modal', async () => {
    const planEntries = [{ skillTypeID: 3300, targetLevel: 3 }];
    render(
      <MemoryRouter initialEntries={['/skills']}>
        <EntityInfoRoute />
        <SkillLink typeId={3315} planEntries={planEntries}>
          Surgical Strike
        </SkillLink>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('link', { name: 'Surgical Strike' }));
    await waitFor(() =>
      expect(useSkillDetailModalStore.getState().request).toEqual({ typeID: 3315, planEntries })
    );
  });
  it('a Ctrl+click does not stage plan entries, and an open then close leaves none staged', async () => {
    const planEntries = [{ skillTypeID: 3300, targetLevel: 3 }];
    render(
      <MemoryRouter initialEntries={['/skills']}>
        <EntityInfoRoute />
        <SkillLink typeId={3315} planEntries={planEntries}>
          Surgical Strike
        </SkillLink>
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Surgical Strike' });
    fireEvent.click(link, { ctrlKey: true });
    expect(useSkillDetailModalStore.getState().staged).toBeNull();

    fireEvent.click(link);
    await waitFor(() => expect(useSkillDetailModalStore.getState().request).not.toBeNull());
    expect(useSkillDetailModalStore.getState().staged).toBeNull();
    act(() => useSkillDetailModalStore.getState().close());
    await waitFor(() => expect(useSkillDetailModalStore.getState().request).toBeNull());
    expect(useSkillDetailModalStore.getState().staged).toBeNull();
  });

  it('strips info when the page changes under it', async () => {
    renderAt('/contacts?tab=a&info=character-1');
    await screen.findByRole('dialog');
    act(() => void probe.navigate('/mail?tab=a&info=character-1'));
    await waitFor(() => expect(probe.search).toBe('?tab=a'));
    expect(probe.pathname).toBe('/mail');
  });

  it('keeps info when Back returns to an entry that has it, after leaving the page', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    act(() => void probe.navigate('/mail'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    act(() => void probe.navigate(-1));
    await waitFor(() => expect(probe.pathname).toBe('/contacts'));
    expect(probe.search).toBe('?tab=a&info=character-1');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('reopens a Place Info or Skill modal the same way when Back returns to its entry', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() =>
      expect(usePlaceInfoModalStore.getState().request).toEqual({ id: 60003760 })
    );
    act(() => void probe.navigate('/mail'));
    await waitFor(() => expect(usePlaceInfoModalStore.getState().request).toBeNull());
    act(() => void probe.navigate(-1));
    await waitFor(() =>
      expect(usePlaceInfoModalStore.getState().request).toEqual({ id: 60003760 })
    );
    expect(probe.search).toBe('?tab=a&info=place-60003760');
  });

  it('strips info on a tab switch within the page', async () => {
    renderAt('/market/browser?info=character-1');
    await screen.findByRole('dialog');
    act(() => void probe.navigate('/market/orders?info=character-1'));
    await waitFor(() => expect(probe.search).toBe(''));
    expect(probe.pathname).toBe('/market/orders');
  });

  it('keeps info, and the modal, through a redirect: the cold tab landing replaces the path', async () => {
    renderAt('/market?info=character-1');
    await screen.findByRole('dialog');
    act(() => void probe.navigate('/market/browser?info=character-1', { replace: true }));
    await waitFor(() => expect(probe.pathname).toBe('/market/browser'));
    expect(probe.search).toBe('?info=character-1');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(usePublicInfoModalStore.getState().request).toEqual({ kind: 'character', id: 1 });
  });

  it('opening info from open info adds a step: Back returns to the first info', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    expect(probe.back).toBeUndefined();
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() => expect(probe.search).toBe('?tab=a&info=place-60003760'));
    expect(probe.back).toBeDefined();

    act(() => probe.back?.());
    await waitFor(() => expect(probe.search).toBe('?tab=a&info=character-1'));
    expect(usePlaceInfoModalStore.getState().request).toBeNull();
    expect(usePublicInfoModalStore.getState().request).toEqual({ kind: 'character', id: 1 });
    expect(probe.back).toBeUndefined();
  });

  it('a programmatic open from open info adds a step, and the dialog shows Back', async () => {
    renderAt('/contacts');
    act(() => openPublicInfoModal('corporation', 7));
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    act(() => openPublicInfoModal('alliance', 9));
    await waitFor(() => expect(probe.search).toBe('?info=alliance-9'));
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    await waitFor(() => expect(probe.search).toBe('?info=corporation-7'));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    );
  });

  it('one Close after several steps returns to the page, and Back then reopens nothing', async () => {
    renderAt('/contacts?tab=a');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() => expect(probe.search).toBe('?tab=a&info=place-60003760'));
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await waitFor(() => expect(probe.search).toBe('?tab=a&info=character-1'));

    act(() => usePublicInfoModalStore.getState().close());
    await waitFor(() => expect(probe.search).toBe('?tab=a'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(probe.back).toBeUndefined();

    act(() => void probe.navigate(-1));
    await waitFor(() => expect(probe.search).toBe('?tab=a'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Close after a step never shows the first info again on its way out', async () => {
    renderAt('/contacts');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() => expect(probe.search).toBe('?info=place-60003760'));
    const shown: unknown[] = [];
    const stop = usePublicInfoModalStore.subscribe((state) => shown.push(state.request));

    act(() => usePlaceInfoModalStore.getState().close());
    await waitFor(() => expect(probe.search).toBe(''));
    stop();
    expect(shown.filter((request) => request !== null)).toEqual([]);
  });

  it('a second Close or Back while one is under way does not go back further', async () => {
    render(
      <MemoryRouter initialEntries={['/mail', '/contacts']} initialIndex={1}>
        <EntityInfoRoute />
        <Probe />
        <CharacterLink id={1}>Pilot One</CharacterLink>
        <PlaceLink id={60003760}>Jita IV - Moon 4</PlaceLink>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await waitFor(() => expect(probe.search).toBe('?info=character-1'));

    act(() => {
      probe.back?.();
      probe.back?.();
    });
    await waitFor(() => expect(probe.search).toBe('?info=place-60003760'));

    act(() => {
      usePlaceInfoModalStore.getState().close();
      usePlaceInfoModalStore.getState().close();
    });
    await waitFor(() => expect(probe.search).toBe(''));
    expect(probe.pathname).toBe('/contacts');
  });

  it('clicking the info already open adds no step', async () => {
    renderAt('/contacts');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    expect(probe.back).toBeUndefined();
    act(() => void probe.navigate(-1));
    await waitFor(() => expect(probe.search).toBe(''));
  });

  it('a step opened on a cold URL goes back to the cold info, and Close leaves the page', async () => {
    renderAt('/contacts?tab=a&info=character-1');
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('link', { name: 'Jita IV - Moon 4' }));
    await waitFor(() => expect(probe.search).toBe('?tab=a&info=place-60003760'));

    act(() => usePlaceInfoModalStore.getState().close());
    await waitFor(() => expect(probe.search).toBe('?tab=a'));
    expect(probe.pathname).toBe('/contacts');
  });

  it('returns focus to the link that opened the modal', async () => {
    renderAt('/contacts');
    const link = screen.getByRole('link', { name: 'Pilot One' });
    link.focus();
    fireEvent.click(link);
    await screen.findByRole('dialog');
    usePublicInfoModalStore.getState().close();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(link).toHaveFocus();
  });
});
