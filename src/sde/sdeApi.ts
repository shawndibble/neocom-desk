import { memoizeAsync } from '@/lib/memoizeAsync';
import { MINUTE_MS } from '@/lib/age';
import { registerTestReset } from '@/lib/testResets';

export const SDE_API_BASE = 'https://sde.evetech.net/tranquility';

const SDE_TIMEOUT_MS = 30_000;
const MIN_RE_RESOLVE_MS = 5 * MINUTE_MS;

export type Localised = Readonly<Partial<Record<string, string>>>;

export function english(text: Localised | undefined): string {
  return text?.en ?? '';
}

function get(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(SDE_TIMEOUT_MS) });
}

let resolvedAt = 0;

const resolveRelease = memoizeAsync(async () => {
  const res = await get(`${SDE_API_BASE}/latest/`);
  if (!res.ok) throw new Error(`SDE API: HTTP ${res.status} resolving the latest release`);
  const { release } = (await res.json()) as { release?: unknown };
  if (typeof release !== 'string') throw new Error('SDE API: the latest release has no id');
  resolvedAt = Date.now();
  return release;
});

let refreshing: Promise<string | null> | null = null;

function newerRelease(stale: string): Promise<string | null> {
  refreshing ??= (async () => {
    const current = await resolveRelease();
    if (current !== stale) return current;
    if (Date.now() - resolvedAt < MIN_RE_RESOLVE_MS) return null;
    resolvedAt = Date.now();
    resolveRelease.reset();
    const fresh = await resolveRelease();
    return fresh === stale ? null : fresh;
  })()
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

function readRecord(release: string, path: string): Promise<Response> {
  return get(`${SDE_API_BASE}/${release}/${path}.json`);
}

async function fetchRecord(path: string): Promise<unknown> {
  const release = await resolveRelease();
  let res = await readRecord(release, path);
  if (res.status === 404) {
    const next = await newerRelease(release);
    if (!next) return null;
    res = await readRecord(next, path);
    if (res.status === 404) return null;
  }
  if (!res.ok) throw new Error(`SDE API: HTTP ${res.status} for ${path}`);
  return res.json();
}

const records = new Map<string, Promise<unknown>>();

export function sdeRecord<T>(table: string, key: number): Promise<T | null> {
  const path = `${table}/${key}`;
  let pending = records.get(path);
  if (!pending) {
    pending = fetchRecord(path).catch((err: unknown) => {
      records.delete(path);
      throw err;
    });
    records.set(path, pending);
  }
  return pending as Promise<T | null>;
}

export function clearSdeRecords(): void {
  records.clear();
  resolveRelease.reset();
  resolvedAt = 0;
  refreshing = null;
}

registerTestReset(clearSdeRecords);
