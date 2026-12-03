import { ESI_USER_AGENT } from './esiClient.js';

export const SDE_API_BASE = 'https://sde.evetech.net/tranquility';

const RELEASE_TTL_MS = 60 * 60 * 1000;
const SDE_TIMEOUT_MS = 10_000;

let release: { id: Promise<string>; at: number } | null = null;

function get(url: string, fetchImpl: typeof fetch): Promise<Response> {
  return fetchImpl(url, {
    headers: { 'User-Agent': ESI_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(SDE_TIMEOUT_MS),
  });
}

async function fetchRelease(fetchImpl: typeof fetch): Promise<string> {
  const res = await get(`${SDE_API_BASE}/latest/`, fetchImpl);
  if (!res.ok) throw new Error(`SDE API: HTTP ${res.status} resolving the latest release`);
  const { release: id } = (await res.json()) as { release?: unknown };
  if (typeof id !== 'string') throw new Error('SDE API: the latest release has no id');
  return id;
}

function currentRelease(fetchImpl: typeof fetch): Promise<string> {
  if (!release || Date.now() - release.at > RELEASE_TTL_MS) {
    const pending = { id: fetchRelease(fetchImpl), at: Date.now() };
    pending.id.catch(() => {
      if (release === pending) release = null;
    });
    release = pending;
  }
  return release.id;
}

export async function sdeRecord<T>(
  table: string,
  key: number,
  fetchImpl: typeof fetch = fetch
): Promise<T | null> {
  const res = await get(
    `${SDE_API_BASE}/${await currentRelease(fetchImpl)}/${table}/${key}.json`,
    fetchImpl
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`SDE API: HTTP ${res.status} for ${table}/${key}`);
  return (await res.json()) as T;
}

export function clearSdeRelease(): void {
  release = null;
}
