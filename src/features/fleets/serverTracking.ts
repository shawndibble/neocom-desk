import { beginAlertsLogin } from '@/app/loginFlow';
import { callableErrorReason } from '@/lib/callableError';
import { readAlertsFleet, readAlertsGrants } from '@/features/notifications/alertsGrant';
import { call } from './fleetSync';

const PENDING_KEY = 'neocom.fleet.serverTracking.pending';

export const SERVER_TRACKING_MAX_HOURS = 12;

export type BeginOutcome = 'started' | 'redirected';

export async function takePendingServerTracking(opId: string): Promise<boolean> {
  try {
    const pending = sessionStorage.getItem(PENDING_KEY) === opId;
    if (pending) sessionStorage.removeItem(PENDING_KEY);
    return pending;
  } catch {
    return false;
  }
}

export async function readServerTracking(bossId: number, opId: string): Promise<number | null> {
  const { until } = await call<{ until: number | null }>(bossId, 'getFleetTrackingCallable', {
    opId,
  });
  return until;
}

export async function startServerTracking(bossId: number, opId: string): Promise<number> {
  const { until } = await call<{ until: number }>(bossId, 'startFleetTrackingCallable', { opId });
  return until;
}

export async function stopServerTracking(bossId: number, opId: string): Promise<void> {
  await call<unknown>(bossId, 'stopFleetTrackingCallable', { opId });
}

async function askForFleetPermission(bossId: number, opId: string): Promise<'redirected'> {
  const alerts = (await readAlertsGrants())[bossId];
  try {
    sessionStorage.setItem(PENDING_KEY, opId);
  } catch {}
  await beginAlertsLogin(bossId, {
    nearby: false,
    fleet: true,
    notifications: alerts?.status === 'active',
  });
  return 'redirected';
}

export async function beginServerTracking(
  bossId: number,
  opId: string
): Promise<{ outcome: 'started'; until: number } | { outcome: 'redirected' }> {
  const covered = (await readAlertsFleet()).characterIds.includes(bossId);
  if (!covered) return { outcome: await askForFleetPermission(bossId, opId) };
  try {
    return { outcome: 'started', until: await startServerTracking(bossId, opId) };
  } catch (error) {
    if (callableErrorReason(error) !== 'no-grant') throw error;
    return { outcome: await askForFleetPermission(bossId, opId) };
  }
}
