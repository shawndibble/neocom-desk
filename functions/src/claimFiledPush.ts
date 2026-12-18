import type { Firestore } from 'firebase-admin/firestore';
import { CLAIM_NOTIFY_BUDGET_MS } from './claimFiledAlert.js';
import { finishedWithin } from './officerNotify.js';
import type { PushSender } from './projectionStore.js';
import { deliverServerEvent } from './serverEventStore.js';
import type { ClaimFiledFire } from './serverEvents.js';

export interface ClaimPushDeps {
  db: Firestore;
  now: () => number;
  push?: PushSender;
  log?: (message: string, meta?: Record<string, unknown>) => void;
  notifyBudgetMs?: number;
}

type FiresOf = (now: number) => Promise<readonly ClaimFiledFire[]>;

async function deliver(
  deps: ClaimPushDeps,
  push: PushSender,
  firesOf: FiresOf,
  meta: Record<string, unknown>
): Promise<void> {
  try {
    const now = deps.now();
    const fires = await firesOf(now);
    await Promise.all(fires.map((fire) => deliverServerEvent(deps.db, push, fire, now, deps.log)));
  } catch (err) {
    deps.log?.('claimFiled push failed', {
      ...meta,
      error: err instanceof Error ? err.name : 'unknown',
    });
  }
}

export async function notifyClaimFiled(
  deps: ClaimPushDeps,
  firesOf: FiresOf,
  meta: Record<string, unknown>
): Promise<void> {
  if (!deps.push) return;
  const done = await finishedWithin(
    deliver(deps, deps.push, firesOf, meta),
    deps.notifyBudgetMs ?? CLAIM_NOTIFY_BUDGET_MS
  );
  if (!done) deps.log?.('claimFiled push timed out', meta);
}
