import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { ESI_REGISTRY } from '@/esi/registry';
import { useNeedsLogin } from '@/stores/authFailure';
import { EMPTY_ATTENDANCE } from '@/engine/fleets/attendance';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import type { FleetOp } from '@/engine/fleets/types';
import { renderPageRoute } from '@/test/renderPage';
import { seedCharacter, seedGrant } from '@/test/seed';
import { FleetOpPage } from './FleetOpPage';

const show = async (patch: Partial<FleetOp>, search = '') => {
  await db.fleetOps.put(opFixture({ name: 'Home defence', ...patch }));
  window.history.pushState({}, '', `/fleets/op-1${search}`);
  renderPageRoute('/fleets/:opId', <FleetOpPage />);
  await screen.findByRole('heading', { name: 'Home defence' });
};

const RECENT = Date.now() - 3_600_000;

const seen = {
  ...EMPTY_ATTENDANCE,
  lastReadAt: 3_600_000,
  pilots: [{ characterId: 2, spans: [{ from: 0, to: 3_600_000, shipTypeId: 1, systemId: 1 }] }],
};

describe('FleetOpPage', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
  });

  it('gives the creator of a planned op tracking and edit controls', async () => {
    await show({});
    expect(screen.getByRole('button', { name: 'Start tracking' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Attendance' })).not.toBeInTheDocument();
  });

  it('hides creator controls from everyone else and offers to sign up', async () => {
    await show({ characterId: 9, bossId: 9 });
    expect(screen.getByRole('button', { name: 'Sign up' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start tracking' })).not.toBeInTheDocument();
  });

  it('offers anyone viewing a link op its link, without creator controls', async () => {
    const user = userEvent.setup();
    await show({ characterId: 9, bossId: 9, audience: { kind: 'link', id: null, name: '' } });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete op' })).not.toBeInTheDocument();
  });

  it.each([
    ['planned', {}],
    ['live', { startedAt: RECENT }],
    ['done', { startedAt: 0, endedAt: 3_600_000 }],
  ])('offers the creator of a %s op delete, not cancel', async (_state, patch) => {
    const user = userEvent.setup();
    await show({ audience: { kind: 'link', id: null, name: '' }, ...patch });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: /cancel/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Delete op' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(/signed-up pilots/i);
  });

  it('lists the waitlist above sign-ups while live', async () => {
    await show(
      { startedAt: RECENT, signUps: [signUpFixture(2)], waiting: [signUpFixture(3)] },
      '?tab=signups'
    );
    const names = screen.getAllByRole('table').map((table) => table.getAttribute('aria-label'));
    expect(names).toEqual(['Waitlist', 'Sign-ups']);
  });

  it('tells a member who is tracking a live op, without offering to start', async () => {
    await show({ characterId: 9, bossId: 9, bossName: 'Kade', startedAt: RECENT });
    expect(screen.getByRole('status')).toHaveTextContent('Kade is fleet boss');
    expect(screen.queryByRole('button', { name: /tracking/i })).not.toBeInTheDocument();
  });

  it.each(['signups', 'attendance'])(
    'lands an old %s link on the finished op pilots, by outcome',
    async (tab) => {
      await show(
        {
          startedAt: 0,
          endedAt: 3_600_000,
          attendance: seen,
          signUps: [signUpFixture(3)],
          waiting: [signUpFixture(4)],
        },
        `?tab=${tab}`
      );
      const table = screen.getByRole('table', { name: 'Pilots' });
      expect(table).toHaveTextContent('Walk-in');
      expect(table).toHaveTextContent('No show');
      expect(table).toHaveTextContent('Not invited');
    }
  );

  it('says that the server refused to share the op', async () => {
    const op = opFixture();
    await show({
      refusal: { of: 'publish', reason: 'too-many-ops', header: op, lastReadAt: null },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('too many open ops');
  });

  it('keeps reopening a finished op in the more actions menu', async () => {
    const user = userEvent.setup();
    await show({ startedAt: 0, endedAt: 3_600_000 });
    expect(screen.queryByRole('button', { name: 'Reopen op' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Reopen op' }));
    await waitFor(async () => {
      expect((await db.fleetOps.get('op-1'))!.endedAt).toBeNull();
    });
  });

  it('sums up a finished op', async () => {
    await show({ startedAt: 0, endedAt: 3_600_000, attendance: seen }, '?tab=summary');
    expect(screen.getByRole('button', { name: 'Copy report' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Split payout' })).toBeInTheDocument();
  });

  describe('fleet boss login prompt', () => {
    const scopes = [ESI_REGISTRY.getCharacterFleet.scope, ESI_REGISTRY.getFleetMembers.scope];
    const loginPrompt = () => screen.queryByRole('button', { name: /^(Log in|Grant in EVE)$/ });

    beforeEach(async () => {
      await db.tokens.clear();
      await useNeedsLogin.getState().setValue([]);
    });

    it('is absent while the saved login works', async () => {
      await seedGrant(1, scopes);
      await show({});
      expect(loginPrompt()).not.toBeInTheDocument();
    });

    it('asks for a missing fleet permission', async () => {
      await seedGrant(1, []);
      await show({});
      expect(await screen.findByRole('button', { name: 'Grant in EVE' })).toBeInTheDocument();
    });

    it.each([
      ['EVE refused the fleet read', { startedAt: RECENT, trackStatus: 'no-access' as const }, []],
      ['EVE refused the saved login', {}, [1]],
    ])('asks to log in again when %s', async (_case, patch, needsLogin) => {
      await seedGrant(1, scopes);
      await useNeedsLogin.getState().setValue(needsLogin);
      await show(patch);
      expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    });
  });
});
