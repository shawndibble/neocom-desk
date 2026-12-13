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

const show = async (characterId: number, claims: LossClaim[]) => {
  await db.fleetOps.put(
    opFixture({
      characterId,
      reimbursement: TERMS,
      claims,
      startedAt: 0,
      endedAt: 5_000,
      attendance: EMPTY_ATTENDANCE,
    })
  );
  render(
    <MemoryRouter>
      <Held />
    </MemoryRouter>
  );
  await screen.findByRole('list', { name: 'Loss claims' });
};

describe('ReimbursementPanel', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
  });

  it('shows the creator the flags and approves the suggested amount', async () => {
    await show(1, [claim({})]);
    expect(screen.getByText('Not seen on the op')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve the claim of Loser Two' }));
    expect(await screen.findByText('Approved')).toBeInTheDocument();
    const held = (await db.fleetOps.get('op-1'))!.claims![0]!;
    expect(held).toMatchObject({ state: 'approved', amountIsk: 500_000 });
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
