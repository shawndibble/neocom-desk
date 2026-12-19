import {
  acrossCharactersKey,
  CHARACTER_SHARED_EVENT_IDS,
  occurrenceKey,
} from '@/engine/occurrenceKey';
import { isEventEnabledFor } from '../eventSelection';
import type { AnyNotificationFire } from '../pollDomains';
import type { CharacterUpdate, LiveChannels } from './pollCharacter';

const SHARED_FIRE_EVENT_IDS = [
  'skyhookRaidableNearby',
  'incursionNearby',
  ...CHARACTER_SHARED_EVENT_IDS,
] as const;

type SharedFire = Extract<AnyNotificationFire, { eventId: (typeof SHARED_FIRE_EVENT_IDS)[number] }>;

function isShared(fire: AnyNotificationFire): fire is SharedFire {
  return (SHARED_FIRE_EVENT_IDS as readonly string[]).includes(fire.eventId);
}

function sharedKey(fire: SharedFire): string {
  const key = occurrenceKey(fire, 0);
  return acrossCharactersKey(fire.eventId, fire.characterId, key) ?? key;
}

function distanceOf(fire: SharedFire): number {
  return fire.eventId === 'newCalendarEvent' || fire.eventId === 'calendarEventStarting'
    ? 0
    : fire.jumps;
}

function rank(fire: SharedFire, update: CharacterUpdate, channels: LiveChannels): number[] {
  const visible =
    (channels.browser && isEventEnabledFor(update.eventPrefs, fire.eventId, 'browser')) ||
    (channels.feed && isEventEnabledFor(update.eventPrefs, fire.eventId, 'feed'));
  return [visible ? 0 : 1, distanceOf(fire), fire.characterId];
}

function before(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

export function keepOneSharedFire(
  updates: readonly CharacterUpdate[],
  channels: LiveChannels
): CharacterUpdate[] {
  const best = new Map<string, { characterId: number; rank: number[] }>();
  for (const update of updates) {
    for (const fire of update.fires) {
      if (!isShared(fire)) continue;
      const key = sharedKey(fire);
      const mine = rank(fire, update, channels);
      const held = best.get(key);
      if (held === undefined || before(mine, held.rank)) {
        best.set(key, { characterId: update.characterId, rank: mine });
      }
    }
  }
  return updates.map((update) => ({
    ...update,
    fires: update.fires.filter(
      (fire) => !isShared(fire) || best.get(sharedKey(fire))?.characterId === update.characterId
    ),
  }));
}
