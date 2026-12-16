import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { Layout } from './Layout';
import { IDLE_SYNC_STATUS } from '@/sync/statusFixtures';
import { stubViewport } from '@/test/viewport';

vi.mock('@/sync', () => ({
  getSyncStatus: () => IDLE_SYNC_STATUS,
  subscribeSyncStatus: () => () => {},
}));
vi.mock('@/features/corp/useCorpAccess', () => ({ useCorpAccess: vi.fn() }));

const started = vi.hoisted(() => ({
  names: [] as string[],
  spy: (name: string) => () => {
    started.names.push(name);
    return null;
  },
}));
vi.mock('@/features/notifications/ForegroundNotificationPoller', () => ({
  ForegroundNotificationPoller: started.spy('alerts'),
}));
vi.mock('@/features/fleets/FleetTracker', () => ({ FleetTracker: started.spy('fleet') }));
vi.mock('@/features/character/finishSetup/FinishSetupHost', () => ({
  FinishSetupHost: started.spy('finish-setup'),
}));
vi.mock('@/features/netWorth/NetWorthSnapshotRecorder', () => ({
  NetWorthSnapshotRecorder: started.spy('net-worth'),
}));
vi.mock('@/features/corpTaxBook/MailQueueMount', () => ({ MailQueueMount: started.spy('mail') }));
vi.mock('@/features/corp/CorpGrantPrompt', () => ({ CorpGrantPrompt: started.spy('corp-grant') }));
vi.mock('@/features/communities/requestBadge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/communities/requestBadge')>()),
  useRequestBadgePoll: () => void started.names.push('requests'),
}));
vi.mock('@/features/corp/moons/moonsNavAttention', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/corp/moons/moonsNavAttention')>()),
  useMoonsAttentionPoll: () => void started.names.push('moons'),
}));

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/overview']}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/overview" element={<div>page content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  started.names = [];
  stubViewport(() => true);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  vi.mocked(useCorpAccess).mockReturnValue({
    state: 'none',
    capabilities: NO_CORP_CAPABILITIES,
    missingScopes: [],
    roles: [],
    readFailed: false,
    retry: () => {},
  });
  await db.characters.clear();
});

describe('Layout in Visitor mode', () => {
  it('shows the SSO button where the Character switcher sits and locks the other pages', async () => {
    renderLayout();
    const rail = screen.getByRole('complementary');
    expect(
      await within(rail).findByRole('button', { name: 'Log in with EVE Online' })
    ).toBeVisible();
    expect(within(rail).queryByRole('link', { name: 'Switch character' })).not.toBeInTheDocument();
    const wallet = within(rail).getByRole('link', { name: /wallet/i });
    expect(wallet).toHaveAttribute('data-locked', 'true');
  });

  it('starts no per-Character loop', async () => {
    renderLayout();
    await screen.findByText('page content');
    expect(started.names).toEqual([]);
  });

  it('starts the loops once a Character exists', async () => {
    await db.characters.put({ characterId: 5, name: 'Pilot', ownerHash: 'h', addedAt: 0 });
    renderLayout();
    await screen.findByText('page content');
    await vi.waitFor(() => expect(started.names).toContain('alerts'));
  });
});
