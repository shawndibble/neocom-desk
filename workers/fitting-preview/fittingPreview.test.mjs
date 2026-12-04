import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { handleRequest, inflateHull } from './fittingPreview.mjs';

function code(body, version = '2') {
  return `${version}.${deflateRawSync(Buffer.from(body)).toString('base64url')}`;
}

const HTML = [
  '<title>Neocom Desk</title>',
  '<meta property="og:title" content="Neocom Desk">',
  '<meta property="og:image" content="https://neocomdesk.com/promo.webp">',
  '<meta name="twitter:card" content="summary_large_image">',
].join('');
const hull = (4310).toString(36);

function origin(status = 404) {
  return (input) =>
    input instanceof Request
      ? Promise.resolve(new Response(HTML, { status, headers: { 'content-type': 'text/html' } }))
      : Promise.resolve(Response.json({ name: 'Raven' }));
}

function req(f) {
  return new Request(
    `https://neocomdesk.com/ships/fittings/edit${f === undefined ? '' : `?f=${f}`}`
  );
}

describe('inflateHull', () => {
  it('reads the hull id from a valid code', async () => {
    expect(await inflateHull(code(`${hull}|||||`))).toBe(4310);
  });

  it.each(['', 'x', '9.abc', '2.', '2.!!!', '2.AAAA', `2.${'a'.repeat(20001)}`])(
    'rejects %s',
    async (c) => {
      expect(await inflateHull(c)).toBeNull();
    }
  );

  it('rejects a non-numeric hull', async () => {
    expect(await inflateHull(code('!!||'))).toBeNull();
  });
});

describe('fitting preview', () => {
  it('answers 200 with the hull name and render for a valid code', async () => {
    const res = await handleRequest(req(code(`${hull}|||||`)), origin());
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toContain('Raven fitting - Neocom Desk');
    expect(text).toContain('images.evetech.net/types/4310/render');
  });

  it('keeps the generic card, still 200, for an invalid code', async () => {
    const fetchFn = vi.fn(origin());
    const res = await handleRequest(req('nope'), fetchFn);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('content="Neocom Desk"');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('keeps the generic card when the hull name cannot be read', async () => {
    const fetchFn = (input) =>
      input instanceof Request
        ? origin()(input)
        : Promise.resolve(new Response('no', { status: 500 }));
    const res = await handleRequest(req(code(`${hull}|||||`)), fetchFn);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('content="Neocom Desk"');
  });

  it('answers a HEAD probe with 200 too', async () => {
    const res = await handleRequest(
      new Request(`https://neocomdesk.com/ships/fittings/edit?f=${code(`${hull}|||||`)}`, {
        method: 'HEAD',
      }),
      origin()
    );
    expect(res.status).toBe(200);
  });

  it.each([
    ['no code', req()],
    ['another path', new Request('https://neocomdesk.com/ships/fittings/editor?f=x')],
    ['a POST', new Request('https://neocomdesk.com/ships/fittings/edit?f=x', { method: 'POST' })],
  ])('leaves the origin answer alone for %s', async (_, request) => {
    const res = await handleRequest(request, origin());
    expect(res.status).toBe(404);
  });

  it('does not mask an origin error', async () => {
    const res = await handleRequest(req(code(`${hull}|||||`)), origin(503));
    expect(res.status).toBe(503);
  });
});
