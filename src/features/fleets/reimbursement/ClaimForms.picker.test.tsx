import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ESI_REGISTRY } from '@/esi/registry';
import { opFixture } from '@/engine/fleets/testOps';
import { seedCharacter, seedGrant } from '@/test/seed';

const mocks = vi.hoisted(() => ({
  losses: vi.fn(),
  file: vi.fn(async () => ({})),
}));
vi.mock('@/features/corp/srp/lostLosses', () => ({ loadLostLosses: mocks.losses }));
vi.mock('./claimStore', () => ({ fileLossClaim: mocks.file, addLossClaim: vi.fn() }));

import { FileForm } from './ClaimForms';

const NOW = Date.now();
const HASH = 'b'.repeat(40);
const op = opFixture({ startedAt: NOW - 3_600_000, endedAt: null });

const loss = (killmailId: number, minutesAgo: number) => ({
  killmailId,
  killmailHash: HASH,
  hullTypeId: 621,
  classId: 26,
  solarSystemId: 30000142,
  killedAt: NOW - minutesAgo * 60_000,
});

const show = () =>
  render(
    <MemoryRouter>
      <FileForm op={op} filers={[{ id: 1, name: 'Juno' }]} />
    </MemoryRouter>
  );

describe('FileForm loss picker', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await seedCharacter(1, 'Juno');
    await seedGrant(1, [ESI_REGISTRY.getCharacterKillmailsRecent.scope!]);
    mocks.losses.mockResolvedValue([loss(7, 30), loss(8, 90)]);
  });

  it('offers the pilot recent losses from the op, and files the one picked', async () => {
    const user = userEvent.setup();
    show();
    const select = await screen.findByLabelText('Your recent losses');
    await waitFor(() => expect(select.querySelectorAll('option').length).toBe(2));
    await user.selectOptions(select, select.querySelectorAll('option')[1]!.value);
    await user.click(screen.getByRole('button', { name: 'Claim loss' }));
    expect(mocks.file).toHaveBeenCalledWith(
      'op-1',
      1,
      `https://esi.evetech.net/latest/killmails/7/${HASH}/`
    );
  });

  it('still takes a pasted link', async () => {
    const user = userEvent.setup();
    show();
    await user.type(
      await screen.findByLabelText('Killmail link'),
      'https://zkillboard.com/kill/9/'
    );
    await user.click(screen.getByRole('button', { name: 'Claim loss' }));
    expect(mocks.file).toHaveBeenCalledWith('op-1', 1, 'https://zkillboard.com/kill/9/');
  });

  it('shows only the paste box when the pilot has not allowed reading killmails', async () => {
    await seedGrant(1, []);
    show();
    expect(await screen.findByLabelText('Killmail link')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your recent losses')).not.toBeInTheDocument();
  });
});
