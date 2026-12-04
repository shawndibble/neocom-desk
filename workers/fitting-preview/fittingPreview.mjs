const ESI_TYPES = 'https://esi.evetech.net/latest/universe/types/';
const IMAGE_SERVER = 'https://images.evetech.net/types/';
const FIT_PATH = '/ships/fittings/edit';
const MAX_ENCODED_LENGTH = 20000;
const MAX_BODY_BYTES = 65536;
const SHARE_VERSIONS = new Set(['1', '2', '3']);
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const BASE36 = /^[0-9a-z]+$/;

export async function inflateHull(code) {
  const dot = code.indexOf('.');
  if (dot === -1 || !SHARE_VERSIONS.has(code.slice(0, dot))) return null;
  const encoded = code.slice(dot + 1);
  if (encoded === '' || encoded.length > MAX_ENCODED_LENGTH || !BASE64URL.test(encoded))
    return null;
  try {
    const bin = atob(
      encoded
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(encoded.length / 4) * 4, '=')
    );
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const head = new TextDecoder().decode(await new Blob(chunks).arrayBuffer()).split('|')[0];
    if (!BASE36.test(head)) return null;
    const id = parseInt(head, 36);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function escapeAttr(value) {
  return value.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function hullName(id, fetchFn) {
  try {
    const res = await fetchFn(`${ESI_TYPES}${id}/`, {
      headers: {
        'X-Compatibility-Date': '2026-11-19',
        'X-User-Agent': 'neocom-desk-fitting-preview (https://neocomdesk.com)',
      },
      cf: { cacheEverything: true, cacheTtl: 86400 },
    });
    if (!res.ok) return null;
    const { name } = await res.json();
    return typeof name === 'string' && name !== '' ? name : null;
  } catch {
    return null;
  }
}

export async function handleRequest(request, fetchFn = fetch) {
  const origin = await fetchFn(request);
  const url = new URL(request.url);
  const type = origin.headers.get('content-type') ?? '';
  const code = url.searchParams.get('f');
  const isFitLink =
    ['GET', 'HEAD'].includes(request.method) &&
    url.pathname.replace(/\/$/, '') === FIT_PATH &&
    code !== null &&
    code !== '';
  if (!isFitLink || origin.status !== 404 || !type.includes('text/html')) return origin;

  const headers = new Headers(origin.headers);
  ['content-length', 'content-encoding', 'etag'].forEach((h) => headers.delete(h));
  const ok = new Response(origin.body, { status: 200, statusText: 'OK', headers });
  if (request.method === 'HEAD') return ok;

  const id = await inflateHull(code);
  const name = id === null ? null : await hullName(id, fetchFn);
  if (id === null || name === null) return ok;

  const title = `${name} fitting - Neocom Desk`;
  const description = `A shared ${name} fitting on Neocom Desk. Open it to see the modules and stats.`;
  const image = `${IMAGE_SERVER}${id}/render?size=512`;
  const swap = (html, attr, key, value) =>
    html.replace(
      new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`),
      (_, open, close) => open + escapeAttr(value) + close
    );
  let html = await ok.text();
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`);
  html = swap(html, 'property', 'og:title', title);
  html = swap(html, 'property', 'og:description', description);
  html = swap(html, 'name', 'description', description);
  html = swap(html, 'property', 'og:image', image);
  html = swap(html, 'property', 'og:image:width', '512');
  html = swap(html, 'property', 'og:image:height', '512');
  html = swap(html, 'name', 'twitter:card', 'summary');
  return new Response(html, { status: 200, statusText: 'OK', headers });
}
