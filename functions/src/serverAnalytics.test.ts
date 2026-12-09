import { afterEach, describe, expect, it, vi } from 'vitest';
import { trackServer } from './serverAnalytics.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

const okFetch = () => vi.fn(() => Promise.resolve(new Response('{}', { status: 200 })));

describe('trackServer', () => {
  it('sends nothing without a key', async () => {
    vi.stubEnv('POSTHOG_KEY', '');
    const fetch = okFetch();
    await trackServer('corp_book_sync_run', { grants: 1 } as never, { fetch });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('posts one anonymous event under the fixed server id', async () => {
    vi.stubEnv('POSTHOG_KEY', 'phc_abc');
    const fetch = okFetch();
    await trackServer(
      'callable_action',
      { group: 'alerts', action: 'saveAlertGrant', outcome: 'ok', code: 'ok' },
      { fetch, now: () => new Date('2026-12-09T10:00:00Z') }
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://us.i.posthog.com/capture/');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      api_key: 'phc_abc',
      event: 'callable_action',
      distinct_id: 'server',
      timestamp: '2026-12-09T10:00:00.000Z',
      properties: {
        group: 'alerts',
        action: 'saveAlertGrant',
        outcome: 'ok',
        code: 'ok',
        $process_person_profile: false,
        $geoip_disable: true,
        $lib: 'neocom-desk-functions',
      },
    });
  });

  it('honours POSTHOG_HOST, ignoring a trailing slash', async () => {
    vi.stubEnv('POSTHOG_KEY', 'phc_abc');
    vi.stubEnv('POSTHOG_HOST', 'https://eu.i.posthog.com/');
    const fetch = okFetch();
    await trackServer('corp_book_sync_run', {} as never, { fetch });
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://eu.i.posthog.com/capture/'
    );
  });

  it('never rejects, whether the request throws or answers an error', async () => {
    vi.stubEnv('POSTHOG_KEY', 'phc_abc');
    await expect(
      trackServer('corp_book_sync_run', {} as never, {
        fetch: () => Promise.reject(new Error('down')),
      })
    ).resolves.toBeUndefined();
    await expect(
      trackServer('corp_book_sync_run', {} as never, {
        fetch: () => Promise.resolve(new Response('no', { status: 500 })),
      })
    ).resolves.toBeUndefined();
  });
});
