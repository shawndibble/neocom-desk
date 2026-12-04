import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { VettingKillSummary } from '@/engine/vetting';
import { VettingKillHistory } from './VettingKillHistory';

const names = vi.hoisted(() => ({
  typeNames: new Map([
    [17738, 'Loki'],
    [587, 'Rifter'],
  ]),
  systemNames: new Map([[30000142, 'Jita']]),
}));

vi.mock('./useKillNames', () => ({ useKillNames: () => names }));

const summary = (over: Partial<VettingKillSummary> = {}): VettingKillSummary => ({
  kills: 142,
  losses: 37,
  iskDestroyed: 18_400_000_000,
  iskLost: 4_100_000_000,
  soloKills: 17,
  lastAt: '2026-11-25T10:00:00.000Z',
  ships: [
    { shipTypeId: 17738, count: 41 },
    { shipTypeId: 587, count: 12 },
  ],
  systems: [{ systemId: 30000142, count: 58 }],
  capped: false,
  ...over,
});

const show = (value: VettingKillSummary) =>
  render(
    <MemoryRouter>
      <VettingKillHistory summary={value} characters={3} tab="open" reviewId="v-1" />
    </MemoryRouter>
  );

describe('VettingKillHistory', () => {
  it('shows the totals, the solo share, the ships and systems, and links to every row', () => {
    show(summary());
    expect(screen.getByText('Kill history')).toBeInTheDocument();
    expect(screen.getByText('142')).toBeInTheDocument();
    expect(screen.getByText('37')).toBeInTheDocument();
    expect(screen.getByText('12%')).toBeInTheDocument();
    expect(screen.getByText(/Loki 41.*Rifter 12/)).toBeInTheDocument();
    expect(screen.getByText('Jita 58')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open all kills and losses in Kill history' })
    ).toHaveAttribute('href', '/corp/vetting/open/v-1/data/kills');
    expect(screen.queryByText(/newest 200/)).not.toBeInTheDocument();
  });

  it('leaves out ships and systems whose names have not loaded, never showing ids', () => {
    names.typeNames = new Map([[587, 'Rifter']]);
    names.systemNames = new Map();
    show(summary());
    names.typeNames = new Map([
      [17738, 'Loki'],
      [587, 'Rifter'],
    ]);
    names.systemNames = new Map([[30000142, 'Jita']]);
    expect(screen.getByText('Rifter 12')).toBeInTheDocument();
    expect(screen.queryByText(/17738|30000142/)).not.toBeInTheDocument();
  });

  it('says when zKillboard returned more than it was asked to keep', () => {
    show(summary({ capped: true }));
    expect(screen.getByText(/newest 200 kills and 200 losses/)).toBeInTheDocument();
  });

  it('says an empty history is a result, not a clearance, and offers no list', () => {
    show(summary({ kills: 0, losses: 0, soloKills: 0, lastAt: null, ships: [], systems: [] }));
    expect(screen.getByText('No kills or losses found')).toBeInTheDocument();
    expect(screen.getByText(/not a clearance/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
