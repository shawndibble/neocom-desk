import {
  OFFICER_NOTIFY_MAX,
  OFFICER_NOTIFY_RECENT_DAYS,
  recentEditorIds,
} from './officerNotify.js';
import type { CorpTaxBookSyncStoppedFire, SyncStoppedAlertReason } from './serverEvents.js';
import type { StopReason } from './corpTaxBookScheduledSync.js';

export const SYNC_STOPPED_EDITOR_DAYS = OFFICER_NOTIFY_RECENT_DAYS;
export const SYNC_STOPPED_NOTIFY_MAX = OFFICER_NOTIFY_MAX;
export const SYNC_STOPPED_NOTIFY_BUDGET_MS = 5000;

export function isAlertedStop(reason: StopReason): reason is SyncStoppedAlertReason {
  return reason !== 'book-off';
}

const holderGone = (reason: SyncStoppedAlertReason): boolean =>
  reason === 'role-lost' || reason === 'left-corp';

export function syncStoppedRecipients(
  officers: readonly unknown[],
  holderCharacterId: number,
  reason: SyncStoppedAlertReason,
  now: number
): number[] {
  const editors = recentEditorIds(officers, now);
  const told = holderGone(reason)
    ? editors.filter((id) => id !== holderCharacterId)
    : [holderCharacterId, ...editors];
  return [...new Set(told)].slice(0, SYNC_STOPPED_NOTIFY_MAX);
}

export function syncStoppedFires(
  recipients: readonly number[],
  stop: {
    corporationId: number;
    reason: SyncStoppedAlertReason;
    characterName: string;
    stoppedAt: number;
  }
): CorpTaxBookSyncStoppedFire[] {
  return recipients.map((characterId) => ({
    eventId: 'corpTaxBookSyncStopped',
    characterId,
    corporationId: stop.corporationId,
    reason: stop.reason,
    characterName: stop.characterName,
    stoppedAt: stop.stoppedAt,
  }));
}
