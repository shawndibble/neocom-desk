import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ClosedDayPlan } from '@/engine/corpTaxBook/closedDayFix';
import type { BookRowView } from '@/engine/corpTaxBook/personal';

vi.mock('./resolveSubmit', () => ({
  tellNotPaying: vi.fn(),
  tellNotOwed: vi.fn(),
  sendProof: vi.fn(),
  countHeldDonations: vi.fn(),
}));
vi.mock('./notPaying', async (actual) => ({
  ...(await actual<typeof import('./notPaying')>()),
  useNotPaying: () => ({ hidden: new Set(), hide: vi.fn(async () => undefined), show: vi.fn() }),
}));
vi.mock('../ClosedDayConflict', () => ({
  ClosedDayFacts: ({ plan }: { plan: ClosedDayPlan }) => <p>Facts for {plan.date}</p>,
  ClosedDayFixPreview: () => <p>Preview</p>,
}));

import { conflictTarget, type ResolveTarget } from './targets';
import { useResolve } from './useResolve';

const plan = (date: string) =>
  ({ date, state: 'conflict', characterId: 7, books: [], fixes: [] }) as unknown as ClosedDayPlan;
const day = (date: string) =>
  ({
    state: 'paid',
    date,
    corporationId: 1,
    corpName: 'Bureau',
    characterId: 7,
    oreLines: [],
    billed: 500,
  }) as unknown as BookRowView;
const closed = ['2026-11-01', '2026-11-02', '2026-11-03'].map((d) =>
  conflictTarget(day(d), undefined, plan(d))
);

function Harness({
  list,
  start,
  onFixRecords,
}: {
  list: ResolveTarget[];
  start: number;
  onFixRecords: (plan: ClosedDayPlan) => void;
}) {
  const resolve = useResolve({
    corpView: null,
    nameOf: () => 'Kestrel',
    reloadCorpBooks: vi.fn(),
    madePayments: [],
    linked: new Set(),
    onPay: vi.fn(),
    onFixRecords,
    names: { payee: (id) => id, corp: (id) => String(id), typeNames: new Map() },
  });
  return (
    <>
      <button type="button" onClick={() => resolve.review(list, start)}>
        Review
      </button>
      {resolve.dialog}
    </>
  );
}

const heading = () => screen.getByRole('heading', { level: 2 }).textContent;

describe('useResolve stepping through closed-day Conflicts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('steps to the next and previous day inside one dialog, saying which of how many', async () => {
    const user = userEvent.setup();
    render(<Harness list={closed} start={0} onFixRecords={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(heading()).toMatch(/^2026-11-01/);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous day' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next day' }));
    expect(heading()).toMatch(/^2026-11-02/);
    expect(screen.getByText('Facts for 2026-11-02')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(heading()).toMatch(/^2026-11-02/);
  });

  it('opens on the day it was asked to, and moves on to the next day once one is fixed', async () => {
    const user = userEvent.setup();
    const onFixRecords = vi.fn();
    render(<Harness list={closed} start={1} onFixRecords={onFixRecords} />);
    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(heading()).toMatch(/^2026-11-02/);
    await user.click(screen.getByRole('button', { name: 'Fix my records' }));
    expect(onFixRecords).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-11-02' }));
    expect(heading()).toMatch(/^2026-11-03/);
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fix my records' }));
    expect(heading()).toMatch(/^2026-11-01/);
    await user.click(screen.getByRole('button', { name: 'Fix my records' }));
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('moves on after Done once a day is resolved, and offers no stepping from its result', async () => {
    const user = userEvent.setup();
    render(<Harness list={closed} start={0} onFixRecords={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('radio', { name: /Not paying/ }));
    await user.click(screen.getByRole('button', { name: 'Hide it' }));
    expect(await screen.findByText(/listed under Not paying/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(heading()).toMatch(/^2026-11-02/);
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
  });

  it('shows no stepper for a single day', async () => {
    const user = userEvent.setup();
    render(<Harness list={closed.slice(0, 1)} start={0} onFixRecords={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull();
  });
});
