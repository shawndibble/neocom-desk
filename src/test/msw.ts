import { afterAll, afterEach, beforeAll } from 'vitest';
import { http, HttpResponse, type RequestHandler } from 'msw';
import { setupServer } from 'msw/node';
import { SDE_API_BASE } from '@/sde/sdeApi';

export function mswServer(...handlers: RequestHandler[]): ReturnType<typeof setupServer> {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}

export const SDE_TEST_RELEASE = 'test-release';

export function sdeRecords(records: Readonly<Record<string, unknown>>): RequestHandler[] {
  return [
    http.get(`${SDE_API_BASE}/latest/`, () => HttpResponse.json({ release: SDE_TEST_RELEASE })),
    http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/:table/:file`, ({ params }) => {
      const key = `${String(params.table)}/${String(params.file).replace(/\.json$/, '')}`;
      const body = records[key];
      return body === undefined
        ? HttpResponse.json({ error: 'Not found' }, { status: 404 })
        : HttpResponse.json(body);
    }),
  ];
}
