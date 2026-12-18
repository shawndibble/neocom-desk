import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';

const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  begin: vi.fn(async () => undefined),
}));
vi.mock('./fleetSync', () => ({ call: mocks.call }));
vi.mock('@/app/loginFlow', () => ({ beginAlertsLogin: mocks.begin }));

import {
  beginServerTracking,
  readServerTracking,
  stopServerTracking,
  takePendingServerTracking,
} from './serverTracking';

const BOSS = 111;

beforeEach(async () => {
  vi.clearAllMocks();
  sessionStorage.clear();
  await db.settings.clear();
});

const holdsFleet = () =>
  db.settings.put({ key: 'alertsFleet', value: { supported: true, characterIds: [BOSS] } });

describe('beginServerTracking', () => {
  it('starts straight away when the Character already allowed fleet reading', async () => {
    await holdsFleet();
    mocks.call.mockResolvedValue({ until: 5 });
    expect(await beginServerTracking(BOSS, 'op1')).toEqual({ outcome: 'started', until: 5 });
    expect(mocks.call).toHaveBeenCalledWith(BOSS, 'startFleetTrackingCallable', { opId: 'op1' });
    expect(mocks.begin).not.toHaveBeenCalled();
  });

  it('asks for the one missing permission first, with no Alerts, and remembers the op', async () => {
    expect(await beginServerTracking(BOSS, 'op1')).toEqual({ outcome: 'redirected' });
    expect(mocks.begin).toHaveBeenCalledWith(BOSS, {
      nearby: false,
      fleet: true,
      notifications: false,
    });
    expect(await takePendingServerTracking('op1')).toBe(true);
    expect(await takePendingServerTracking('op1')).toBe(false);
  });

  it('keeps Alerts on the request when the Character has it', async () => {
    await db.settings.put({
      key: 'alertsGrants',
      value: { [BOSS]: { status: 'active', enabledAt: 1 } },
    });
    await beginServerTracking(BOSS, 'op1');
    expect(mocks.begin).toHaveBeenCalledWith(BOSS, {
      nearby: false,
      fleet: true,
      notifications: true,
    });
  });

  it('asks again when the server says the grant is gone, and passes other failures on', async () => {
    await holdsFleet();
    mocks.call.mockRejectedValueOnce({ details: { reason: 'no-grant' } });
    expect((await beginServerTracking(BOSS, 'op1')).outcome).toBe('redirected');
    mocks.call.mockRejectedValueOnce({ details: { reason: 'ended' } });
    await expect(beginServerTracking(BOSS, 'op1')).rejects.toBeTruthy();
  });
});

describe('server tracking reads and stops', () => {
  it('reads the time left and stops through the router', async () => {
    mocks.call.mockResolvedValueOnce({ until: 9 });
    expect(await readServerTracking(BOSS, 'op1')).toBe(9);
    mocks.call.mockResolvedValueOnce(undefined);
    await stopServerTracking(BOSS, 'op1');
    expect(mocks.call).toHaveBeenLastCalledWith(BOSS, 'stopFleetTrackingCallable', { opId: 'op1' });
  });
});
