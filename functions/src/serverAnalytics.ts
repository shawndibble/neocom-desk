import type { CallableGroup } from './callableManifest.js';

export interface ServerEvents {
  callable_action: {
    group: CallableGroup;
    action: string;
    outcome: 'ok' | 'error';
    code: string;
  };
  corp_book_sync_run: {
    grants: number;
    synced: number;
    skipped: number;
    stopped: number;
    budgetStopped: boolean;
    feedersRead: number;
    feedersStale: number;
    feedersSkipped: number;
    feedersDisconnected: number;
  };
}

export type ServerEventName = keyof ServerEvents;

export interface ServerAnalyticsDeps {
  fetch?: typeof fetch;
  now?: () => Date;
}

const DEFAULT_HOST = 'https://us.i.posthog.com';
const SERVER_ID = 'server';
const TIMEOUT_MS = 2000;

export async function trackServer<Name extends ServerEventName>(
  name: Name,
  properties: ServerEvents[Name],
  deps: ServerAnalyticsDeps = {}
): Promise<void> {
  const key = process.env.POSTHOG_KEY;
  if (!key) return;
  const host = (process.env.POSTHOG_HOST || DEFAULT_HOST).replace(/\/+$/, '');
  try {
    const response = await (deps.fetch ?? fetch)(`${host}/capture/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        api_key: key,
        event: name,
        distinct_id: SERVER_ID,
        timestamp: (deps.now?.() ?? new Date()).toISOString(),
        properties: {
          ...properties,
          $process_person_profile: false,
          $geoip_disable: true,
          $lib: 'neocom-desk-functions',
        },
      }),
    });
    void response.body?.cancel();
  } catch {
    return;
  }
}
