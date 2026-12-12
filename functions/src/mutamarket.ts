import { DAY_MS, HOUR_MS } from './timeConstants.js';
import { ESI_USER_AGENT } from './esiClient.js';
import { isPlainRecord } from './guards.js';

const MUTAMARKET_API = 'https://mutamarket.com/api';
const MUTAMARKET_SITE = 'https://mutamarket.com';

export const MUTAMARKET_USER_AGENT = `${ESI_USER_AGENT}; contact: https://github.com/neocomdesk/neocom-desk/issues`;

export const ESTIMATE_TTL_MS = 6 * HOUR_MS;
export const NO_ESTIMATE_TTL_MS = DAY_MS;
const ESTIMATOR_STATS_TTL_MS = DAY_MS;
export const NOT_IMPORTED_TTL_MS = HOUR_MS;
export const IMPORT_FAILURE_BACKOFF_MS = HOUR_MS;
export const IMPORT_MIN_GAP_MS = 3_000;
export const MAX_PENDING_IMPORTS = 5;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_CACHE_ENTRIES = 5_000;

export interface EstimateInput {
  typeId: number;
  itemId: number;
  importIfMissing: boolean;
}

export type MutamarketEstimate =
  | { status: 'priced'; value: number; valueUpdatedAt: string | null; url: string | null }
  | { status: 'no-estimate'; url: string | null }
  | { status: 'not-imported' }
  | { status: 'unknown' };

export class MutamarketUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MutamarketUnavailableError';
  }
}

export class MutamarketBusyError extends Error {
  constructor() {
    super('MutaMarket import queue is full');
    this.name = 'MutamarketBusyError';
  }
}

export class MutamarketInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MutamarketInputError';
  }
}

function positiveId(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new MutamarketInputError(`${field} must be a positive integer`);
  }
  return value;
}

export function parseEstimateInput(d: unknown): EstimateInput {
  if (!isPlainRecord(d)) {
    throw new MutamarketInputError('expected { typeId, itemId, importIfMissing? }');
  }
  if (d.importIfMissing !== undefined && typeof d.importIfMissing !== 'boolean') {
    throw new MutamarketInputError('importIfMissing must be a boolean');
  }
  return {
    typeId: positiveId(d.typeId, 'typeId'),
    itemId: positiveId(d.itemId, 'itemId'),
    importIfMissing: d.importIfMissing === true,
  };
}

export function parseModuleEnvelope(body: unknown, typeId: number): MutamarketEstimate {
  const data = isPlainRecord(body) ? body.data : undefined;
  if (!isPlainRecord(data)) return { status: 'unknown' };
  const type = data.type;
  if (!isPlainRecord(type) || type.id !== typeId) return { status: 'unknown' };
  const slug = typeof data.slug === 'string' && /^[a-z0-9-]+$/.test(data.slug) ? data.slug : null;
  const url = slug ? `${MUTAMARKET_SITE}/modules/${slug}` : null;
  const value = data.estimated_value;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return { status: 'no-estimate', url };
  }
  const updatedAt = data.estimated_value_updated_at;
  return {
    status: 'priced',
    value,
    valueUpdatedAt: typeof updatedAt === 'string' ? updatedAt : null,
    url,
  };
}

function parseEstimatorStatistics(body: unknown): Map<number, boolean> {
  const out = new Map<number, boolean>();
  if (!Array.isArray(body)) return out;
  for (const row of body) {
    if (!isPlainRecord(row) || typeof row.type_id !== 'number') continue;
    out.set(row.type_id, typeof row.r2 === 'number');
  }
  return out;
}

export interface MutamarketDeps {
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const defaultDeps: MutamarketDeps = {
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

interface Cached<V> {
  value: V;
  expiresAt: number;
}

class BoundedTtlMap<V> {
  private readonly entries = new Map<string, Cached<V>>();

  get(key: string, now: number): V | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt > now) return hit.value;
    this.entries.delete(key);
    return undefined;
  }

  set(key: string, value: V, expiresAt: number): void {
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt });
    if (this.entries.size > MAX_CACHE_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }
}

function ttlFor(estimate: MutamarketEstimate): number {
  if (estimate.status === 'priced') return ESTIMATE_TTL_MS;
  if (estimate.status === 'not-imported') return NOT_IMPORTED_TTL_MS;
  return NO_ESTIMATE_TTL_MS;
}

export class MutamarketProxy {
  private readonly deps: MutamarketDeps;
  private readonly estimates = new BoundedTtlMap<MutamarketEstimate>();
  private readonly importBackoff = new BoundedTtlMap<true>();
  private readonly inFlight = new Map<string, Promise<MutamarketEstimate>>();
  private stats: Cached<Map<number, boolean>> | null = null;
  private statsInFlight: Promise<Map<number, boolean>> | null = null;
  private importTail: Promise<unknown> = Promise.resolve();
  private pendingImports = 0;
  private lastImportAt = Number.NEGATIVE_INFINITY;

  constructor(deps: Partial<MutamarketDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  estimate(input: EstimateInput): Promise<MutamarketEstimate> {
    const key = `${input.typeId}:${input.itemId}`;
    const cached = this.estimates.get(key, this.deps.now());
    if (cached && !(cached.status === 'not-imported' && input.importIfMissing)) {
      return Promise.resolve(cached);
    }
    const flightKey = `${key}:${input.importIfMissing}`;
    const running = this.inFlight.get(flightKey);
    if (running) return running;
    const run = this.lookup(key, input).finally(() => this.inFlight.delete(flightKey));
    this.inFlight.set(flightKey, run);
    return run;
  }

  private async lookup(
    key: string,
    { typeId, itemId, importIfMissing }: EstimateInput
  ): Promise<MutamarketEstimate> {
    const trainedByType = await this.estimatorStats();
    const trained = trainedByType.get(typeId);
    if (trained === undefined) return { status: 'unknown' };

    const got = await this.request(`${MUTAMARKET_API}/modules/${itemId}`, { method: 'GET' });
    if (got.status === 200) return this.remember(key, parseModuleEnvelope(got.body, typeId));
    if (got.status !== 404) throw new MutamarketUnavailableError(`GET module: ${got.status}`);

    if (!trained) return this.remember(key, { status: 'no-estimate', url: null });
    if (!importIfMissing) return this.remember(key, { status: 'not-imported' });
    if (this.importBackoff.get(key, this.deps.now())) {
      throw new MutamarketUnavailableError('import backing off after a failure');
    }

    const posted = await this.enqueueImport(() =>
      this.request(`${MUTAMARKET_API}/modules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type_id: typeId, item_id: itemId }),
      })
    ).catch((err: unknown) => {
      if (err instanceof MutamarketUnavailableError) this.backOffImport(key);
      throw err;
    });
    if (posted.status === 200) {
      return this.remember(key, parseModuleEnvelope(posted.body, typeId));
    }
    if (posted.status === 400 || posted.status === 404 || posted.status === 422) {
      return this.remember(key, { status: 'unknown' });
    }
    this.backOffImport(key);
    throw new MutamarketUnavailableError(`POST module: ${posted.status}`);
  }

  private backOffImport(key: string): void {
    this.importBackoff.set(key, true, this.deps.now() + IMPORT_FAILURE_BACKOFF_MS);
  }

  private remember(key: string, value: MutamarketEstimate): MutamarketEstimate {
    this.estimates.set(key, value, this.deps.now() + ttlFor(value));
    return value;
  }

  private async estimatorStats(): Promise<Map<number, boolean>> {
    if (this.stats && this.stats.expiresAt > this.deps.now()) return this.stats.value;
    if (!this.statsInFlight) {
      this.statsInFlight = (async () => {
        const res = await this.request(`${MUTAMARKET_API}/estimator-statistics`, {
          method: 'GET',
        });
        if (res.status !== 200) {
          throw new MutamarketUnavailableError(`estimator-statistics: ${res.status}`);
        }
        const parsed = parseEstimatorStatistics(res.body);
        if (parsed.size === 0) throw new MutamarketUnavailableError('estimator-statistics empty');
        this.stats = { value: parsed, expiresAt: this.deps.now() + ESTIMATOR_STATS_TTL_MS };
        return parsed;
      })().finally(() => {
        this.statsInFlight = null;
      });
    }
    return this.statsInFlight;
  }

  private async enqueueImport<T>(run: () => Promise<T>): Promise<T> {
    if (this.pendingImports >= MAX_PENDING_IMPORTS) throw new MutamarketBusyError();
    this.pendingImports += 1;
    const turn = this.importTail.then(async () => {
      const wait = this.lastImportAt + IMPORT_MIN_GAP_MS - this.deps.now();
      if (wait > 0) await this.deps.sleep(wait);
      try {
        return await run();
      } finally {
        this.lastImportAt = this.deps.now();
      }
    });
    this.importTail = turn.catch(() => undefined);
    try {
      return await turn;
    } finally {
      this.pendingImports -= 1;
    }
  }

  private async request(
    url: string,
    init: { method: string; headers?: Record<string, string>; body?: string }
  ): Promise<{ status: number; body: unknown }> {
    let response: Response;
    try {
      response = await this.deps.fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          'User-Agent': MUTAMARKET_USER_AGENT,
          ...init.headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new MutamarketUnavailableError(err instanceof Error ? err.message : 'fetch failed');
    }
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => {});
      return { status: response.status, body: null };
    }
    try {
      return { status: 200, body: await response.json() };
    } catch {
      throw new MutamarketUnavailableError('unreadable JSON');
    }
  }
}
