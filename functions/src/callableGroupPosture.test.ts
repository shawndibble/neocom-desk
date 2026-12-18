import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallableRequest } from 'firebase-functions/v2/https';
import type { CallableAction } from './callableManifest.js';
import type { ActionSpec } from './callableRouter.js';

vi.hoisted(() => {
  process.env.EVE_CLIENT_ID = 'test-client';
});
vi.mock('./serverAnalytics.js', () => ({ trackServer: vi.fn(() => Promise.resolve()) }));
vi.mock('./corpTaxBookVersionTracking.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./corpTaxBookVersionTracking.js')>();
  return { ...actual, withBookVersions: vi.fn(actual.withBookVersions) };
});

import { withBookVersions } from './corpTaxBookVersionTracking.js';
import { alertsCall, fleetCall } from './index.js';

type Posture = ActionSpec['auth'];

const ALERTS: Record<CallableAction<'alerts'>, Posture> = {
  registerDevice: 'public',
  saveAlertGrant: 'public',
  deleteAlertGrant: 'signedIn',
};

const FLEET: Record<CallableAction<'fleet'>, Posture> = {
  publishFleetOpCallable: 'signedIn',
  closeFleetOpCallable: 'signedIn',
  setFleetEntryCallable: 'signedIn',
  manageFleetEntryCallable: 'signedIn',
  uploadFleetAttendanceCallable: 'signedIn',
  listFleetOpsCallable: 'signedIn',
  readLinkFleetOpCallable: 'optional',
  purgeMyFleetOpsCallable: 'signedIn',
  fileFleetClaimCallable: 'signedIn',
  addFleetClaimCallable: 'signedIn',
  decideFleetClaimCallable: 'signedIn',
  startFleetTrackingCallable: 'signedIn',
  stopFleetTrackingCallable: 'signedIn',
  getFleetTrackingCallable: 'signedIn',
};

const NO_AUTH = undefined;
const NO_OWNER_HASH = { uid: 'char:1', token: {} };
const SIGNED_IN = { uid: 'char:1', token: { ownerHash: 'owner-1' } };

type Router = { run: (request: CallableRequest<unknown>) => unknown };

async function outcome(router: Router, action: string, auth: unknown, data: unknown = {}) {
  try {
    await router.run({ data: { action, data }, auth } as CallableRequest<unknown>);
  } catch (error) {
    const { code, details } = error as { code?: string; details?: { reason?: string } };
    return { code, reason: details?.reason };
  }
  return { code: 'resolved', reason: undefined };
}

const UNAUTHENTICATED = { code: 'unauthenticated', reason: 'not-signed-in' };
const BAD_INPUT = { code: 'invalid-argument', reason: undefined };

const CASES: [group: string, router: Router, action: string, posture: Posture][] = [
  ...Object.entries(ALERTS).map(([action, posture]): [string, Router, string, Posture] => [
    'alerts',
    alertsCall as Router,
    action,
    posture,
  ]),
  ...Object.entries(FLEET).map(([action, posture]): [string, Router, string, Posture] => [
    'fleet',
    fleetCall as Router,
    action,
    posture,
  ]),
];

describe('callable posture', () => {
  it.each(CASES)('%s %s (%s) with no sign-in', async (_group, router, action, posture) => {
    expect(await outcome(router, action, NO_AUTH)).toEqual(
      posture === 'signedIn' ? UNAUTHENTICATED : BAD_INPUT
    );
  });

  it.each(CASES)(
    '%s %s (%s) with a sign-in that has no owner hash',
    async (_group, router, action, posture) => {
      expect(await outcome(router, action, NO_OWNER_HASH)).toEqual(
        posture === 'public' ? BAD_INPUT : UNAUTHENTICATED
      );
    }
  );
});

describe('signed-in fleet actions', () => {
  it('pass the sign-in check and fail on their input', async () => {
    const reachesInput = Object.entries(FLEET).filter(
      ([action, posture]) =>
        posture === 'signedIn' &&
        action !== 'listFleetOpsCallable' &&
        action !== 'purgeMyFleetOpsCallable'
    );
    for (const [action] of reachesInput) {
      expect([action, await outcome(fleetCall as Router, action, SIGNED_IN, 'x')]).toEqual([
        action,
        BAD_INPUT,
      ]);
    }
  });
});

describe('version stamping', () => {
  beforeEach(() => {
    vi.mocked(withBookVersions).mockClear();
  });

  it('wraps every alerts call', async () => {
    await outcome(alertsCall as Router, 'registerDevice', NO_AUTH);
    await outcome(alertsCall as Router, 'deleteAlertGrant', NO_AUTH);
    expect(withBookVersions).toHaveBeenCalledTimes(2);
  });

  it('wraps no fleet call', async () => {
    await outcome(fleetCall as Router, 'publishFleetOpCallable', NO_AUTH);
    await outcome(fleetCall as Router, 'readLinkFleetOpCallable', NO_AUTH);
    expect(withBookVersions).not.toHaveBeenCalled();
  });
});
