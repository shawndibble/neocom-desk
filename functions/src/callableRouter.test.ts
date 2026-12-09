import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallableRequest } from 'firebase-functions/v2/https';
import { createActionGroup } from './callableRouter.js';

const trackServer = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('./serverAnalytics.js', () => ({ trackServer }));

beforeEach(() => trackServer.mockClear());

const req = (data: unknown) => ({ data, auth: { uid: 'char:1' } }) as CallableRequest<unknown>;

describe('createActionGroup', () => {
  it('runs the named handler with the inner data and the original request fields', async () => {
    const group = createActionGroup();
    group.register('a', (r) => ({ got: r.data, uid: r.auth?.uid }));
    group.register('b', () => 'other');
    expect(await group.route(req({ action: 'a', data: { x: 1 } }))).toEqual({
      got: { x: 1 },
      uid: 'char:1',
    });
  });

  it('returns the handler it registered, for a standalone export', () => {
    const group = createActionGroup();
    const handler = () => 1;
    expect(group.register('a', handler)).toBe(handler);
  });

  it.each([undefined, null, 'a', {}, { action: 7 }, { action: 'missing' }])(
    'rejects %j as invalid-argument',
    (body) => {
      const group = createActionGroup();
      group.register('a', () => 1);
      expect(() => group.route(req(body))).toThrow(
        expect.objectContaining({ code: 'invalid-argument', message: 'Unknown action' })
      );
    }
  );

  it('refuses a duplicate action name', () => {
    const group = createActionGroup();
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

  it('records nothing for a group with no name, or for an unknown action', () => {
    const group = createActionGroup();
    group.register('a', () => 1);
    group.route(req({ action: 'a' }));
    expect(() => createActionGroup('vetting').route(req({ action: 'x' }))).toThrow();
    expect(trackServer).not.toHaveBeenCalled();
  });
});
