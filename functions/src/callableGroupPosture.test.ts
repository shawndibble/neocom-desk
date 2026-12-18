import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallableRequest } from 'firebase-functions/v2/https';
import type { CallableAction } from './callableManifest.js';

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

type Posture = 'signedIn' | 'public' | 'optional';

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

const rows = (table: Record<string, Posture>, postures: Posture[]) =>
  Object.entries(table).filter(([, posture]) => postures.includes(posture));

describe.each([
  ['alerts', alertsCall as Router, ALERTS],
  ['fleet', fleetCall as Router, FLEET],
])('%s callable posture', (_group, router, table) => {
  it('rejects a call with no sign-in for every signed-in action', async () => {
    for (const [action] of rows(table, ['signedIn'])) {
      expect([action, await outcome(router, action, NO_AUTH)]).toEqual([action, UNAUTHENTICATED]);
    }
  });

  it('rejects a sign-in with no owner hash for every signed-in action', async () => {
    for (const [action] of rows(table, ['signedIn'])) {
      expect([action, await outcome(router, action, NO_OWNER_HASH)]).toEqual([
        action,
        UNAUTHENTICATED,
      ]);
    }
  });

  it('lets a call with no sign-in through to input parsing for every public or optional action', async () => {
    for (const [action] of rows(table, ['public', 'optional'])) {
      expect([action, await outcome(router, action, NO_AUTH)]).toEqual([action, BAD_INPUT]);
    }
  });

  it('never looks at the sign-in of a public action', async () => {
    for (const [action] of rows(table, ['public'])) {
      expect([action, await outcome(router, action, NO_OWNER_HASH)]).toEqual([action, BAD_INPUT]);
    }
  });

  it('checks the sign-in of an optional action when one is sent', async () => {
    for (const [action] of rows(table, ['optional'])) {
      expect([action, await outcome(router, action, NO_OWNER_HASH)]).toEqual([
        action,
        UNAUTHENTICATED,
      ]);
    }
  });
});

describe('signed-in fleet actions', () => {
  it('pass the sign-in check and fail on their input', async () => {
    const reachesInput = rows(FLEET, ['signedIn']).filter(
      ([action]) => action !== 'listFleetOpsCallable' && action !== 'purgeMyFleetOpsCallable'
    );
    for (const [action] of reachesInput) {
      expect([action, await outcome(fleetCall as Router, action, SIGNED_IN, 'x')]).toEqual([
        action,
        BAD_INPUT,
      ]);
    }
  });

  it('read the public link of an op with no sign-in', async () => {
    expect(await outcome(fleetCall as Router, 'readLinkFleetOpCallable', NO_AUTH, 'x')).toEqual(
      BAD_INPUT
    );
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
