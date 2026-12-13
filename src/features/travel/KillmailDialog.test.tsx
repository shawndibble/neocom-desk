import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';

const mocks = vi.hoisted(() => ({ loadKillmailFit: vi.fn() }));

vi.mock('./pilotKillmailFit', () => ({ loadKillmailFit: mocks.loadKillmailFit }));
vi.mock('./useTypeLabel', () => ({ useTypeLabel: () => String }));
vi.mock('./useKillReport', () => ({ useKillReport: () => ({}) }));
vi.mock('./KillReport', () => ({
  KillHero: () => <p>Victim</p>,
  KillAttackers: () => null,
  KillItems: () => null,
}));
vi.mock('./LossSummary', () => ({ LossSummary: () => null }));

import { KillmailDialog } from './KillmailDialog';

function show(hullId: number) {
  mocks.loadKillmailFit.mockResolvedValue({
    ok: true,
    detail: { victim: { ship_type_id: hullId } },
    fitting: { shipTypeId: hullId },
    items: [],
  });
  render(<KillmailDialog request={{ killmailId: 7 }} onClose={vi.fn()} onOpenFit={vi.fn()} />);
}

describe('KillmailDialog', () => {
  it('offers to open the fit of a ship', async () => {
    show(626);
    expect(await screen.findByRole('button', { name: 'Open in Fittings' })).toBeInTheDocument();
  });

  it('offers no fit for a capsule', async () => {
    show(670);
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open in Fittings' })).not.toBeInTheDocument();
  });
});
