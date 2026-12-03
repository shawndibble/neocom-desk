import type { Page, Route } from '@playwright/test';
import { characterIdFromAccessToken, mintFirebaseToken, type EmulatorPorts } from './firebase';
import { P_ARDEN } from './pilots';

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

export async function installEmulatorPorts(page: Page, ports: EmulatorPorts): Promise<void> {
  const proxy = (from: string, to: string) => async (route: Route) => {
    const request = route.request();
    const url = request
      .url()
      .replace(`127.0.0.1:${from}`, `127.0.0.1:${to}`)
      .replace(`localhost:${from}`, `127.0.0.1:${to}`);
    try {
      const response = await route.fetch({ url });
      await route.fulfill({ response, headers: { ...response.headers(), ...CORS } });
    } catch (error) {
      console.log('PROXY', String(error).slice(0, 120));
      await route.abort();
    }
  };
  const colonQuery = async (route: Route) => {
    const request = route.request();
    const raw = new URL(request.url());
    const pathname = decodeURIComponent(raw.pathname);
    const marker = '/documents/';
    const at = pathname.indexOf(marker);
    const parent = at < 0 ? '' : pathname.slice(at + marker.length, -':runQuery'.length);
    if (request.method() !== 'POST' || !pathname.endsWith(':runQuery') || !parent.includes(':'))
      return proxy('8080', ports.firestore)(route);
    const body = request.postDataJSON() as {
      structuredQuery: {
        from: { collectionId: string; allDescendants?: boolean }[];
        limit?: number;
      };
    };
    const collectionId = body.structuredQuery.from[0]!.collectionId;
    const query = { ...body.structuredQuery, from: [{ collectionId, allDescendants: true }] };
    delete query.limit;
    const root = `projects/demo-neocom-desk/databases/(default)/documents/${parent}/${collectionId}/`;
    const response = await route.fetch({
      url: `http://127.0.0.1:${ports.firestore}/v1/projects/demo-neocom-desk/databases/(default)/documents:runQuery`,
      headers: { ...request.headers(), authorization: 'Bearer owner' },
      postData: JSON.stringify({ structuredQuery: query }),
    });
    const rows = (await response.json()) as { document?: { name: string } }[];
    const kept = rows.filter(
      (row) =>
        !row.document ||
        (row.document.name.startsWith(root) && !row.document.name.slice(root.length).includes('/'))
    );
    const out = kept.length > 0 ? kept : [{ readTime: new Date().toISOString() }];
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(out),
    });
  };
  await page.route(/^http:\/\/(127\.0\.0\.1|localhost):8080\//, colonQuery);
  await page.route(/^http:\/\/(127\.0\.0\.1|localhost):9099\//, proxy('9099', ports.auth));
}

export async function installMint(
  page: Page,
  ownerHashById: Record<number, string>
): Promise<void> {
  await page.route('**/mintFirebaseToken', async (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: CORS });
    const access =
      (route.request().postDataJSON() as { data?: { accessToken?: string } }).data?.accessToken ??
      '';
    const id = characterIdFromAccessToken(access, P_ARDEN.id);
    const { token, uid, ownerHash } = mintFirebaseToken(
      id,
      ownerHashById[id] ?? P_ARDEN.ownerHash,
      Math.floor(Date.now() / 1000)
    );
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify({ result: { token, uid, ownerHash } }),
    });
  });
}
