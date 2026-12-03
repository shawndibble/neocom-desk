import { memoizeAsync } from '@/lib/memoizeAsync';
import { registerTestReset } from '@/lib/testResets';

export const SDE_API_BASE = 'https://sde.evetech.net/tranquility';

const SDE_TIMEOUT_MS = 30_000;

export type Localised = Readonly<Partial<Record<string, string>>>;

export function english(text: Localised | undefined): string {
  return text?.en ?? '';
}

function get(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(SDE_TIMEOUT_MS) });
}

const resolveRelease = memoizeAsync(async () => {
  const res = await get(`${SDE_API_BASE}/latest/`);
  if (!res.ok) throw new Error(`SDE API: HTTP ${res.status} resolving the latest release`);
  const { release } = (await res.json()) as { release?: unknown };
  if (typeof release !== 'string') throw new Error('SDE API: the latest release has no id');
  return release;
});

async function fetchRecord(path: string): Promise<unknown> {
  const res = await get(`${SDE_API_BASE}/${await resolveRelease()}/${path}.json`);
  if (res.status === 404) return null;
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
}

registerTestReset(clearSdeRecords);
