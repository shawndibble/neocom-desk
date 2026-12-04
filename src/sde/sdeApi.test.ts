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

  describe('a 404 on a retired release', () => {
    const NEXT = '20261209T110648Z';

    function releaseChanges() {
      let latest = RELEASE;
      fetchMock.mockImplementation(async (input) => {
        const url = String(input);
        if (url === `${SDE_API_BASE}/latest/`) return json({ release: latest });
        if (url === `${SDE_API_BASE}/${NEXT}/types/9.json`) return json({ typeID: 9 });
        return json({ error: 'Not found' }, 404);
      });
      return () => {
        latest = NEXT;
      };
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('retries on the release latest now resolves to', async () => {
      const publish = releaseChanges();
      await sdeRecord('types', 2);
      vi.advanceTimersByTime(10 * 60_000);
      publish();
      expect(await sdeRecord('types', 9)).toEqual({ typeID: 9 });
    });

    it('answers null without looping when the release is unchanged', async () => {
      releaseChanges();
      await sdeRecord('types', 2);
      vi.advanceTimersByTime(10 * 60_000);
      expect(await sdeRecord('types', 7)).toBeNull();
      const latestCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/latest/'));
      expect(latestCalls).toHaveLength(2);
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('does not re-resolve again within the rate limit', async () => {
      releaseChanges();
      await sdeRecord('types', 3);
      await sdeRecord('types', 4);
      const latestCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/latest/'));
      expect(latestCalls).toHaveLength(1);
    });

    it('answers null when the re-resolve itself fails', async () => {
      releaseChanges();
      await sdeRecord('types', 2);
      vi.advanceTimersByTime(10 * 60_000);
      fetchMock.mockImplementation(async (input) =>
        String(input).endsWith('/latest/') ? json({}, 503) : json({ error: 'Not found' }, 404)
      );
      expect(await sdeRecord('types', 7)).toBeNull();
    });

    it('shares one re-resolve between concurrent misses', async () => {
      const publish = releaseChanges();
      await sdeRecord('types', 2);
      vi.advanceTimersByTime(10 * 60_000);
      publish();
      const found = await Promise.all([sdeRecord('types', 9), sdeRecord('types', 8)]);
      expect(found).toEqual([{ typeID: 9 }, null]);
      const latestCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/latest/'));
      expect(latestCalls).toHaveLength(2);
    });
  });
});
