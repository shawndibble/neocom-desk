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
vi.mock('./LossSummary', () => ({ LossSummary: () => <p>Loss cost</p> }));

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

  it('puts a caller summary in place of the loss cost, with its actions', async () => {
    mocks.loadKillmailFit.mockResolvedValue({
      ok: true,
      detail: { victim: { ship_type_id: 626 } },
      fitting: null,
      items: [],
    });
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<p>Payout</p>}
        actions={<button type="button">File claim</button>}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(screen.getByText('Payout')).toBeInTheDocument();
    expect(screen.queryByText('Loss cost')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'File claim' })).toBeInTheDocument();
  });

  it('keeps the caller summary when the killmail cannot be read', async () => {
    mocks.loadKillmailFit.mockResolvedValue({ ok: false });
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<p>Payout</p>}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    expect(await screen.findByText('Payout')).toBeInTheDocument();
    expect(screen.queryByText('Victim')).not.toBeInTheDocument();
  });

  it('keeps the summary mounted, and focused, when the killmail arrives', async () => {
    let arrive!: (result: unknown) => void;
    mocks.loadKillmailFit.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<input aria-label="Amount" />}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Amount' });
    input.focus();
    arrive({ ok: true, detail: { victim: { ship_type_id: 626 } }, fitting: null, items: [] });
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('textbox', { name: 'Amount' })).toBe(input);
  });
});
