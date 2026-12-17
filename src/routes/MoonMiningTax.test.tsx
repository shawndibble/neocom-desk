import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { resetRouteSnapshots } from '@/lib/routeSnapshotCache';
import { loadMiningTabPresence } from '@/features/miningTax/tabPresence';
import { MoonMiningTax } from './MoonMiningTax';

vi.mock('@/features/miningTax/tabPresence', async (original) => ({
  ...(await original<typeof import('@/features/miningTax/tabPresence')>()),
  loadMiningTabPresence: vi.fn(),
}));
vi.mock('@/features/miningTax/TaxTab', () => ({
  TaxTab: ({ tabBar }: { tabBar: React.ReactNode }) => <>{tabBar}</>,
}));
vi.mock('@/features/miningTax/LogsTab', () => ({
  LogsTab: ({ tabBar }: { tabBar: React.ReactNode }) => <>{tabBar}</>,
}));

vi.mock('@/features/survey/SurveyTab', () => ({
  SurveyTab: ({ tabBar }: { tabBar: React.ReactNode }) => <>{tabBar}</>,
}));

function Where() {
  return <output>{useLocation().pathname}</output>;
}

function renderAt(pathname: string, state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname, state }]}>
      <MoonMiningTax />
      <Where />
    </MemoryRouter>
  );
}

const where = () => screen.getByRole('status');

describe('MoonMiningTax tabs', () => {
  beforeEach(() => {
    resetRouteSnapshots();
    useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
  });

  it('lands on Logs when there are logs and no tax records', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: true, hasTaxRecords: false });
    renderAt('/mining/tax', { tabRouteDefaulted: true });
    await waitFor(() => expect(where()).toHaveTextContent('/mining/logs'));
  });

  it('keeps a Tax link on Tax even without tax records', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: true, hasTaxRecords: false });
    renderAt('/mining/tax');
    expect(await screen.findByRole('tab', { name: 'Logs' })).toBeInTheDocument();
    expect(where()).toHaveTextContent('/mining/tax');
  });

  it('keeps Tax without logs when there are tax records', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: true });
    renderAt('/mining/logs');
    await waitFor(() => expect(where()).toHaveTextContent('/mining/tax'));
    expect(screen.queryByRole('tab', { name: 'Logs' })).not.toBeInTheDocument();
  });

  it('shows only Survey with neither logs nor tax records', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: false });
    renderAt('/mining/tax', { tabRouteDefaulted: true });
    await waitFor(() => expect(where()).toHaveTextContent('/mining/survey'));
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Survey']);
  });

  it('follows a link to Tax even with nothing on it yet', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: false });
    renderAt('/mining/tax');
    expect(await screen.findByRole('tab', { name: 'Tax' })).toBeInTheDocument();
    expect(where()).toHaveTextContent('/mining/tax');
  });

  it('keeps an opened Tax tab after moving to Survey', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: false });
    renderAt('/mining/tax');
    await userEvent.click(await screen.findByRole('tab', { name: 'Survey' }));
    await waitFor(() => expect(where()).toHaveTextContent('/mining/survey'));
    expect(screen.getByRole('tab', { name: 'Tax' })).toBeInTheDocument();
  });
});

describe('MoonMiningTax on the Survey tab with no active Character', () => {
  beforeEach(() => {
    resetRouteSnapshots();
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  it('stays on the Survey tab with no Character instead of redirecting to Characters', async () => {
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: false });
    renderAt('/mining/survey');
    expect(await screen.findByRole('tab', { name: 'Survey' })).toBeInTheDocument();
    expect(where()).toHaveTextContent('/mining/survey');
  });

  it('opens the Survey tab before the active Character has hydrated', async () => {
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
    vi.mocked(loadMiningTabPresence).mockResolvedValue({ hasLogs: false, hasTaxRecords: false });
    renderAt('/mining/survey');
    expect(await screen.findByRole('tab', { name: 'Survey' })).toBeInTheDocument();
  });
});
