export const FUNCTION_URL = 'https://us-central1-neocom-desk.cloudfunctions.net/shortStartLink';
export const SHORT_PATH = '/short';
export const MAX_BODY_BYTES = 8 * 1024;
export const UPSTREAM_TIMEOUT_MS = 15_000;

export const CLIENT_HEADER = 'x-short-link-client';
export const PROXY_HEADER = 'x-short-link-proxy';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400',
};

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...CORS, ...extra },
  });

async function readCapped(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

export async function handleRequest(
  request,
  env,
  fetchFn = fetch,
  timeoutMs = UPSTREAM_TIMEOUT_MS
) {
  const url = new URL(request.url);
  if (url.pathname !== SHORT_PATH) return json(404, { error: 'not found' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'GET' && request.method !== 'POST') {
    return json(405, { error: 'use GET or POST' }, { allow: 'GET, POST, OPTIONS' });
  }
  if (!env.PROXY_SECRET) return json(500, { error: 'not configured' });

  const ip = request.headers.get('cf-connecting-ip') ?? '';
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: ip || 'unknown' });
    if (!success) return json(429, { error: 'too many requests' }, { 'retry-after': '60' });
  }

  let body;
  if (request.method === 'POST') {
    body = await readCapped(request, MAX_BODY_BYTES);
    if (body === null) return json(413, { error: 'too large' });
  }

  const headers = new Headers();
  const type = request.headers.get('content-type');
  if (type) headers.set('content-type', type);
  headers.set(CLIENT_HEADER, ip);
  headers.set(PROXY_HEADER, env.PROXY_SECRET);

  let upstream;
  let text;
  try {
    upstream = await fetchFn(FUNCTION_URL + url.search, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    text = await upstream.text();
  } catch {
    return json(502, { error: 'could not reach the short link service' });
  }

  const reply = new Headers(CORS);
  const replyType = upstream.headers.get('content-type');
  if (replyType) reply.set('content-type', replyType);
  const retryAfter = upstream.headers.get('retry-after');
  if (retryAfter) reply.set('retry-after', retryAfter);
  return new Response(text, { status: upstream.status, headers: reply });
}
