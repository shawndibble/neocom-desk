import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallableRequest } from 'firebase-functions/v2/https';
import { createActionGroup, defineActionGroup, type ActionSpec } from './callableRouter.js';

const trackServer = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('./serverAnalytics.js', () => ({ trackServer }));

beforeEach(() => trackServer.mockClear());

const req = (data: unknown) => ({ data, auth: { uid: 'char:1' } }) as CallableRequest<unknown>;

describe('createActionGroup', () => {
  it('runs the named handler with the inner data and the original request fields', async () => {
    const group = createActionGroup('alerts');
    group.register('a', (r) => ({ got: r.data, uid: r.auth?.uid }));
    group.register('b', () => 'other');
    expect(await group.route(req({ action: 'a', data: { x: 1 } }))).toEqual({
      got: { x: 1 },
      uid: 'char:1',
    });
  });

  it('returns the handler it registered, for a standalone export', () => {
    const group = createActionGroup('alerts');
    const handler = () => 1;
    expect(group.register('a', handler)).toBe(handler);
  });

  it.each([undefined, null, 'a', {}, { action: 7 }, { action: 'missing' }])(
    'rejects %j as invalid-argument',
    (body) => {
      const group = createActionGroup('alerts');
      group.register('a', () => 1);
      expect(() => group.route(req(body))).toThrow(
        expect.objectContaining({ code: 'invalid-argument', message: 'Unknown action' })
      );
    }
  );

  it('refuses a duplicate action name', () => {
    const group = createActionGroup('alerts');
    group.register('a', () => 1);
    expect(() => group.register('a', () => 2)).toThrow(/Duplicate/);
  });
});

describe('createActionGroup analytics', () => {
  it('records an ok outcome for a named group, sync or async', async () => {
    const group = createActionGroup('alerts');
    group.register('a', () => 1);
    group.register('b', () => Promise.resolve(2));
    expect(group.route(req({ action: 'a' }))).toBe(1);
    await group.route(req({ action: 'b' }));
    expect(trackServer).toHaveBeenNthCalledWith(1, 'callable_action', {
      group: 'alerts',
      action: 'a',
      outcome: 'ok',
      code: 'ok',
    });
    expect(trackServer).toHaveBeenNthCalledWith(2, 'callable_action', {
      group: 'alerts',
      action: 'b',
      outcome: 'ok',
      code: 'ok',
    });
  });

  it('records the error code and rethrows, sync or async', async () => {
    const group = createActionGroup('community');
    const denied = Object.assign(new Error('no'), { code: 'permission-denied' });
    group.register('a', () => {
      throw denied;
    });
    group.register('b', () => Promise.reject(new Error('boom')));
    expect(() => group.route(req({ action: 'a' }))).toThrow(denied);
    await expect(group.route(req({ action: 'b' }))).rejects.toThrow('boom');
    expect(trackServer).toHaveBeenNthCalledWith(1, 'callable_action', {
      group: 'community',
      action: 'a',
      outcome: 'error',
      code: 'permission-denied',
    });
    expect(trackServer).toHaveBeenNthCalledWith(2, 'callable_action', {
      group: 'community',
      action: 'b',
      outcome: 'error',
      code: 'internal',
    });
  });

  it('records nothing for an unknown action', () => {
    expect(() => createActionGroup('vetting').route(req({ action: 'x' }))).toThrow();
    expect(trackServer).not.toHaveBeenCalled();
  });
});

const OWNER = { uid: 'char:7', token: { ownerHash: 'hash-7' } };
const NO_OWNER_HASH = { uid: 'char:7', token: {} };
const NOT_SIGNED_IN = expect.objectContaining({
  code: 'unauthenticated',
  details: { reason: 'not-signed-in' },
});

const call = (action: string, auth?: unknown, data?: unknown) =>
  ({ data: { action, data }, auth }) as CallableRequest<unknown>;

function alertsGroup(versioned = false) {
  const run = vi.fn<(call: unknown) => string>(() => 'ran');
  return {
    run,
    group: defineActionGroup('alerts', {
      versioned,
      actions: {
        registerDevice: { auth: 'public', run },
        saveAlertGrant: { auth: 'optional', run },
        deleteAlertGrant: { auth: 'signedIn', run },
      },
    }),
  };
}

describe('defineActionGroup', () => {
  it('says whether its calls stamp book versions', () => {
    expect(alertsGroup(true).group.versioned).toBe(true);
    expect(alertsGroup().group.versioned).toBe(false);
  });

  it('hands a signed-in action the caller and the inner data', async () => {
    const { group, run } = alertsGroup();
    expect(await group.route(call('deleteAlertGrant', OWNER, { x: 1 }))).toBe('ran');
    expect(run).toHaveBeenCalledWith({
      caller: { uid: 'char:7', ownerHash: 'hash-7' },
      data: { x: 1 },
    });
  });

  it.each([undefined, NO_OWNER_HASH, { uid: 'anon', token: { ownerHash: 'h' } }])(
    'rejects a signed-in action for the sign-in %j without running it',
    async (auth) => {
      const { group, run } = alertsGroup();
      await expect(async () => group.route(call('deleteAlertGrant', auth))).rejects.toThrow(
        NOT_SIGNED_IN
      );
      expect(run).not.toHaveBeenCalled();
    }
  );

  it('runs a public action with no caller, whatever sign-in came with it', () => {
    const { group, run } = alertsGroup();
    group.route(call('registerDevice', undefined, 1));
    group.route(call('registerDevice', NO_OWNER_HASH, 2));
    expect(run).toHaveBeenNthCalledWith(1, { data: 1 });
    expect(run).toHaveBeenNthCalledWith(2, { data: 2 });
  });

  it('hands an optional action the caller when signed in and null when not', () => {
    const { group, run } = alertsGroup();
    group.route(call('saveAlertGrant', OWNER, 'a'));
    group.route(call('saveAlertGrant', undefined, 'b'));
    expect(run).toHaveBeenNthCalledWith(1, {
      caller: { uid: 'char:7', ownerHash: 'hash-7' },
      data: 'a',
    });
    expect(run).toHaveBeenNthCalledWith(2, { caller: null, data: 'b' });
  });

  it('rejects an optional action whose sign-in is malformed', async () => {
    const { group, run } = alertsGroup();
    await expect(async () => group.route(call('saveAlertGrant', NO_OWNER_HASH))).rejects.toThrow(
      NOT_SIGNED_IN
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('answers an unknown action like any other router', () => {
    expect(() => alertsGroup().group.route(call('nope', OWNER))).toThrow(
      expect.objectContaining({ code: 'invalid-argument', message: 'Unknown action' })
    );
  });

  it('records an auth rejection as an error outcome of that action', async () => {
    await expect(async () => alertsGroup().group.route(call('deleteAlertGrant'))).rejects.toThrow();
    expect(trackServer).toHaveBeenCalledWith('callable_action', {
      group: 'alerts',
      action: 'deleteAlertGrant',
      outcome: 'error',
      code: 'unauthenticated',
    });
  });

  it('does not compile a group that misses, repeats or invents an action', () => {
    const open: ActionSpec = { auth: 'public', run: () => 1 };
    defineActionGroup('alerts', {
      versioned: false,
      // @ts-expect-error deleteAlertGrant is missing
      actions: { registerDevice: open, saveAlertGrant: open },
    });
    defineActionGroup('alerts', {
      versioned: false,
      actions: {
        registerDevice: open,
        saveAlertGrant: open,
        deleteAlertGrant: open,
        // @ts-expect-error neverDeclared is not in the manifest
        neverDeclared: open,
      },
    });
    defineActionGroup('alerts', {
      versioned: false,
      actions: {
        registerDevice: open,
        saveAlertGrant: open,
        deleteAlertGrant: open,
        // @ts-expect-error registerDevice is declared twice
        registerDevice: open,
      },
    });
  });
});
