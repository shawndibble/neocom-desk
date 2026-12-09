import posthog from 'posthog-js';
import { db, type CharacterRecord } from '@/db';

const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN as string | undefined;
const host = import.meta.env.VITE_POSTHOG_HOST as string | undefined;

if (token && import.meta.env.MODE !== 'test') {
  posthog.init(token, {
    api_host: host || undefined,
    defaults: '2026-08-30',
    capture_exceptions: true,
    logs: {
      serviceName: 'neocom-desk-web',
      environment: import.meta.env.MODE,
    },
  });
} else if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
  setTimeout(() => {
    throw new Error(
      'VITE_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_PROJECT_TOKEN is configured'
    );
  });
}

function isIdentified(): boolean {
  return posthog.get_property('$user_state') === 'identified';
}

export function identifyCharacter(character: Pick<CharacterRecord, 'characterId' | 'name'>): void {
  try {
    if (!posthog.__loaded || isIdentified()) return;
    posthog.identify(String(character.characterId), { name: character.name });
  } catch {}
}

export async function identifyStoredCharacter(): Promise<void> {
  try {
    if (!posthog.__loaded || isIdentified()) return;
    const characters = await db.characters.toArray();
    const first = characters.reduce<CharacterRecord | undefined>(
      (oldest, c) => (oldest === undefined || c.addedAt < oldest.addedAt ? c : oldest),
      undefined
    );
    if (first) identifyCharacter(first);
  } catch {}
}

export function resetIdentity(): void {
  try {
    if (posthog.__loaded) posthog.reset();
  } catch {}
}

export function captureEvent(event: string, properties?: Record<string, unknown>): void {
  try {
    if (posthog.__loaded) posthog.capture(event, properties);
  } catch {}
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  message: string,
  attributes?: Record<string, string | number | boolean>
): void {
  try {
    if (posthog.__loaded) posthog.logger[level](message, attributes);
  } catch {}
}

export default posthog;
