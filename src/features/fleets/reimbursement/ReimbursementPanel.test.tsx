import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLiveQuery } from 'dexie-react-hooks';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { db } from '@/db';
import { EMPTY_ATTENDANCE } from '@/engine/fleets/attendance';
import type { LossClaim, ReimbursementTerms } from '@/engine/fleets/reimbursement';
import { opFixture } from '@/engine/fleets/testOps';
import { seedCharacter } from '@/test/seed';
import { ReimbursementPanel } from './ReimbursementPanel';

const TERMS: ReimbursementTerms = {
  name: 'Roam',
  percentage: 50,
  maxIsk: null,
  windowDays: 7,
  overrides: [],
};

const claim = (patch: Partial<LossClaim>): LossClaim => ({
  characterId: 2,
  name: 'Loser Two',
  killmailId: 10,
  killmailHash: 'a'.repeat(40),
  killedAt: 1_000,
  shipTypeId: 587,
  classId: 25,
  valueIsk: 1_000_000,
  filedAt: 2_000,
  state: 'pending',
  amountIsk: null,
  reason: null,
  decidedAt: null,
  paidAt: null,
  ...patch,
});

function Held() {
  const op = useLiveQuery(() => db.fleetOps.get('op-1'));
  return op ? <ReimbursementPanel op={op} /> : null;
}

const show = async (
  characterId: number,
  claims: LossClaim[],
  patch: Parameters<typeof opFixture>[0] = {}
) => {
  await db.fleetOps.put(
    opFixture({
      characterId,
      reimbursement: TERMS,
      claims,
      startedAt: 0,
      endedAt: 5_000,
      attendance: EMPTY_ATTENDANCE,
      ...patch,
    })
  );
  render(
    <MemoryRouter>
      <Held />
    </MemoryRouter>
  );
  await screen.findByRole('heading', { name: 'Loss reimbursement' });
  if (claims.length > 0) await screen.findByRole('list', { name: 'Loss claims' });
};

describe('ReimbursementPanel', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
  });

  it('shows the creator the flags and approves the suggested amount', async () => {
    await show(1, [claim({})]);
    expect(screen.getByRole('button', { name: 'Not seen on the op' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve the claim of Loser Two' }));
    expect(await screen.findByText('Approved')).toBeInTheDocument();
    const held = (await db.fleetOps.get('op-1'))!.claims![0]!;
    expect(held).toMatchObject({ state: 'approved', amountIsk: 500_000 });
  });

  it('gives a rejected claim only Edit, with its reason, and reopens the decision', async () => {
    await show(1, [claim({ state: 'rejected', reason: 'Too late' })]);
    expect(screen.getByText('Reason: Too late')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /amount for/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit the claim of Loser Two' }));
    await userEvent.click(screen.getByRole('button', { name: 'Approve the claim of Loser Two' }));
    expect(await screen.findByText('Approved')).toBeInTheDocument();
  });

  it('marks an approved claim paid with a button and undoes it', async () => {
    await show(1, [claim({ state: 'approved', amountIsk: 5 })]);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark the claim of Loser Two paid' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo paid for Loser Two' }));
    expect(await screen.findByText('Approved')).toBeInTheDocument();
  });

  it('says why a pilot cannot claim once the window has closed', async () => {
    await show(9, [claim({ characterId: 1 })]);
    expect(screen.getByText('Claims closed 7 days after the op ended.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Claim loss' })).not.toBeInTheDocument();
  });

  it('asks the creator for a rule set before adding claims to an op that pays nothing', async () => {
    await show(1, [], { audience: { kind: 'link', id: null, name: '' }, reimbursement: null });
    expect(
      screen.getByText('This op reimburses no losses. Pick a rule set to add claims.')
    ).toBeInTheDocument();
  });

  it('shows anyone else only their own claims, with nothing to decide', async () => {
    await show(9, [
      claim({ characterId: 1, name: 'Creator', state: 'rejected', reason: 'Too late' }),
      claim({ killmailId: 11 }),
    ]);
    const list = screen.getByRole('list', { name: 'Loss claims' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(list).toHaveTextContent('Reason: Too late');
    expect(screen.queryByText('Loser Two')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument();
  });
});
