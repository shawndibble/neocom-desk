import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSdeRecords, sdeRecord, SDE_API_BASE } from './sdeApi';

const RELEASE = '20261202T110648Z';
const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  clearSdeRecords();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url === `${SDE_API_BASE}/latest/`) return json({ release: RELEASE });
    if (url.endsWith('/types/587.json')) return json({ typeID: 587, name: { en: 'Rifter' } });
    if (url.endsWith('/types/1.json')) return json({ error: 'Not found' }, 404);
    return json({}, 500);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sdeRecord', () => {
  it('reads the record from the dated release that latest resolves to', async () => {
    expect(await sdeRecord('types', 587)).toEqual({ typeID: 587, name: { en: 'Rifter' } });
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `${SDE_API_BASE}/latest/`,
      `${SDE_API_BASE}/${RELEASE}/types/587.json`,
    ]);
  });

  it('sends no custom header, since the API answers a CORS preflight with 403', async () => {
    await sdeRecord('types', 587);
    for (const [, init] of fetchMock.mock.calls) expect(init?.headers).toBeUndefined();
  });

  it('resolves the release once and caches each record', async () => {
    await Promise.all([sdeRecord('types', 587), sdeRecord('types', 587)]);
    await sdeRecord('types', 587);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('answers null for a record the release does not have', async () => {
    expect(await sdeRecord('types', 1)).toBeNull();
  });

  it('throws on a server error and tries again next time', async () => {
    await expect(sdeRecord('groups', 25)).rejects.toThrow(/500/);
    fetchMock.mockImplementationOnce(async () => json({ groupID: 25 }));
    expect(await sdeRecord('groups', 25)).toEqual({ groupID: 25 });
  });
});
