import { describe, expect, it, vi } from 'vitest';
import { MAX_BODY_BYTES, UPSTREAM_HOST, handleRequest } from './posthogProxy.mjs';

const upstreamOk = () =>
  vi.fn(
    async () => new Response('{"status":1}', { headers: { 'content-type': 'application/json' } })
  );

function req(path, { method = 'POST', body = '{}', headers = {} } = {}) {
  return new Request(`https://t.example${path}`, {
    method,
    body: method === 'GET' || method === 'OPTIONS' ? undefined : body,
    headers,
  });
}

describe('posthog proxy', () => {
  it.each(['/e/', '/i/v0/e/', '/batch/', '/capture/'])('forwards %s to PostHog', async (path) => {
    const fetchFn = upstreamOk();
    const res = await handleRequest(req(`${path}?ip=0&_=1`), fetchFn);
    expect(res.status).toBe(200);
    const [url] = fetchFn.mock.calls[0];
    expect(url.toString()).toBe(`https://${UPSTREAM_HOST}${path}?ip=0&_=1`);
  });

  it.each(['/', '/decide/', '/flags/', '/static/array.js', '/s/', '/api/projects/1', '/e/../api'])(
    'serves nothing else: %s',
    async (path) => {
      const fetchFn = upstreamOk();
      const res = await handleRequest(req(path), fetchFn);
      expect(res.status).toBe(404);
      expect(fetchFn).not.toHaveBeenCalled();
    }
  );

  it('refuses other methods', async () => {
    const res = await handleRequest(req('/e/', { method: 'DELETE' }), upstreamOk());
    expect(res.status).toBe(405);
  });

  it('refuses a body over the cap without calling PostHog', async () => {
    const fetchFn = upstreamOk();
    const res = await handleRequest(
      req('/e/', { headers: { 'content-length': String(MAX_BODY_BYTES + 1) } }),
      fetchFn
    );
    expect(res.status).toBe(413);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refuses a streamed body over the cap that declares no length', async () => {
    const fetchFn = upstreamOk();
    const chunk = new Uint8Array(64 * 1024);
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(chunk);
      },
    });
    const res = await handleRequest(
      new Request('https://t.example/e/', { method: 'POST', body, duplex: 'half' }),
      fetchFn
    );
    expect(res.status).toBe(413);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('forwards a small body unchanged', async () => {
    const fetchFn = upstreamOk();
    await handleRequest(req('/e/', { body: '{"event":"x"}' }), fetchFn);
    expect(new TextDecoder().decode(fetchFn.mock.calls[0][1].body)).toBe('{"event":"x"}');
  });

  it('sends PostHog no cookie, no caller address and no referrer', async () => {
    const fetchFn = upstreamOk();
    await handleRequest(
      req('/e/', {
        headers: {
          'content-type': 'application/json',
          cookie: 'a=b',
          referer: 'https://neocomdesk.com/s/abc',
          origin: 'https://neocomdesk.com',
          'cf-connecting-ip': '203.0.113.9',
          'x-forwarded-for': '203.0.113.9',
        },
      }),
      fetchFn
    );
    const sent = fetchFn.mock.calls[0][1].headers;
    expect(sent.get('content-type')).toBe('application/json');
    for (const name of ['cookie', 'referer', 'origin', 'cf-connecting-ip', 'x-forwarded-for']) {
      expect(sent.has(name)).toBe(false);
    }
  });

  it('answers the CORS preflight itself, for the app origins only', async () => {
    const fetchFn = upstreamOk();
    const ok = await handleRequest(
      req('/e/', { method: 'OPTIONS', headers: { origin: 'https://neocomdesk.com' } }),
      fetchFn
    );
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://neocomdesk.com');
    const other = await handleRequest(
      req('/e/', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }),
      fetchFn
    );
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('adds the CORS header to the answer for an app origin', async () => {
    const res = await handleRequest(
      req('/e/', { headers: { origin: 'https://dev.neocomdesk.com' } }),
      upstreamOk()
    );
    expect(res.headers.get('access-control-allow-origin')).toBe('https://dev.neocomdesk.com');
  });

  it('answers 502 when PostHog cannot be reached', async () => {
    const res = await handleRequest(req('/e/'), async () => {
      throw new Error('down');
    });
    expect(res.status).toBe(502);
  });
});
