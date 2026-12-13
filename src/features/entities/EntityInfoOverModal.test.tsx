import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import '@/i18n';

vi.mock('@/lib/zkillboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/zkillboard')>()),
  fetchPilotStats: vi.fn(async () => ({ kind: 'no-history' })),
  fetchPilotKillmails: vi.fn(async () => ({ ok: true, entries: [] })),
}));
vi.mock('@/sde/loadSde', () => ({ loadTypes: vi.fn(async () => ({})) }));
vi.mock('@/features/travel/KillmailDialog', () => ({
  KillmailDialog: ({
    request,
    onBack,
  }: {
    request: { killmailId: number };
    onBack?: () => void;
  }) => (
    <Modal
      open
      onClose={() => {}}
      onBack={onBack}
      closeOnBack={false}
      title={`Kill ${request.killmailId}`}
    >
      <CharacterLink id={request.killmailId + 1}>Attacker {request.killmailId}</CharacterLink>
    </Modal>
  ),
}));
import { ESI_BASE_URL } from '@/esi/client';
import { db } from '@/db';
import { Modal } from '@/components/ui';
import { PublicInfoModal } from '@/components/PublicInfoModal';
import { usePublicInfoModalStore } from '@/stores/publicInfoModal';
import { EntityInfoRoute } from './EntityInfoRoute';
import { CharacterLink } from './EntityLink';
import { InfoModals } from '@/app/InfoModals';
import { openKillmail } from '@/stores/entityInfoNavigator';

const server = mswServer();
beforeEach(async () => {
  await db.esiCache.clear();
  usePublicInfoModalStore.setState({ request: null });
  server.use(
    http.get(`${ESI_BASE_URL}/characters/:id`, () => HttpResponse.json({}, { status: 404 })),
    http.post(`${ESI_BASE_URL}/characters/affiliation`, () => HttpResponse.json([])),
    http.post(`${ESI_BASE_URL}/universe/names`, () => HttpResponse.json([]))
  );
});

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

describe('?info= opened from inside an open Modal', () => {
  it('is a real same-page push: Back closes only the info modal, not the modal under it', async () => {
    window.history.replaceState(null, '', '/contracts');
    render(
      <BrowserRouter>
        <EntityInfoRoute />
        <Modal open onClose={() => {}} title="Outer detail">
          <CharacterLink id={1}>Pilot One</CharacterLink>
        </Modal>
        <PublicInfoModal />
        <Where />
      </BrowserRouter>
    );
    fireEvent.click(screen.getByRole('link', { name: 'Pilot One' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?info=character-1'));
    await waitFor(() => expect(usePublicInfoModalStore.getState().request).not.toBeNull());

    window.history.back();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/contracts$/));
    await waitFor(() => expect(usePublicInfoModalStore.getState().request).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Outer detail' })).toBeInTheDocument();
  });
});

describe('a killmail in the ?info= chain', () => {
  it('steps back one dialog at a time, over the dialog the chain started from', async () => {
    window.history.replaceState(null, '', '/travel/safety');
    const closeOuter = vi.fn();
    render(
      <BrowserRouter>
        <InfoModals />
        <Modal open onClose={closeOuter} title="Outer detail">
          <p>list</p>
        </Modal>
        <Where />
      </BrowserRouter>
    );
    const where = () => screen.getByTestId('where');
    const at = (text: string | RegExp) => waitFor(() => expect(where()).toHaveTextContent(text));

    openKillmail(10, { hash: 'aa' });
    await at('?info=killmail-10-aa');
    fireEvent.click(await screen.findByRole('link', { name: 'Attacker 10' }));
    await at('?info=character-11');
    openKillmail(20);
    await at('?info=killmail-20');
    fireEvent.click(await screen.findByRole('link', { name: 'Attacker 20' }));
    await at('?info=character-21');

    for (const previous of ['killmail-20', 'character-11', 'killmail-10-aa']) {
      window.history.back();
      await at(`?info=${previous}`);
    }
    expect(await screen.findByRole('dialog', { name: 'Kill 10' })).toBeInTheDocument();
    expect(closeOuter).not.toHaveBeenCalled();
    window.history.back();
    await at(/^\/travel\/safety$/);
    expect(screen.getByRole('dialog', { name: 'Outer detail' })).toBeInTheDocument();
  });
});
