export const UPSTREAM_HOST = 'us.i.posthog.com';
export const MAX_BODY_BYTES = 256 * 1024;

const PATHS = new Set(['/e/', '/i/v0/e/', '/batch/', '/capture/']);
const ALLOWED_ORIGINS = new Set([
  'https://neocomdesk.com',
  'https://www.neocomdesk.com',
  'https://dev.neocomdesk.com',
  'http://localhost:5173',
]);
const FORWARDED_HEADERS = ['content-type', 'content-encoding', 'accept', 'user-agent'];

function cors(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

async function readCapped(request, limit) {
  if (!request.body) return new Uint8Array();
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
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

const refuse = (status, extra = {}) => new Response(null, { status, headers: extra });

export async function handleRequest(request, fetchFn = fetch) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (!PATHS.has(url.pathname)) return refuse(404);
  if (request.method === 'OPTIONS') return refuse(204, cors(origin));
  if (request.method !== 'GET' && request.method !== 'POST') return refuse(405);
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return refuse(413);

  const body = request.method === 'POST' ? await readCapped(request, MAX_BODY_BYTES) : undefined;
  if (body === null) return refuse(413);

  const headers = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const target = new URL(url.pathname + url.search, `https://${UPSTREAM_HOST}`);
  let upstream;
  try {
    upstream = await fetchFn(target, {
      method: request.method,
      headers,
      body,
    });
  } catch {
    return refuse(502, cors(origin));
  }
  const out = new Headers();
  const type = upstream.headers.get('content-type');
  if (type) out.set('content-type', type);
  for (const [name, value] of Object.entries(cors(origin))) out.set(name, value);
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
