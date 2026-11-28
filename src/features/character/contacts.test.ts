import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import { configureEsi, ESI_BASE_URL } from '@/esi/client';
import { db } from '@/db';
import { useAuthFailure } from '@/stores/authFailure';
import { contactLabelNames, loadContactLabels, loadContacts, loadOrgContacts } from './contacts';

const CHAR_ID = 91;
const server = mswServer();

beforeEach(async () => {
  configureEsi({ getToken: vi.fn(async () => 'tok') });
  await db.esiCache.clear();
});
afterEach(() => {
  configureEsi({ getToken: null });
});

const CONTACT = (id: number) => ({
  contact_id: id,
  contact_type: 'character' as const,
  standing: 5,
  is_blocked: false,
  is_watched: false,
});

describe('loadContacts', () => {
  it('concatenates every page and caches the combined result', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/contacts`, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page');
        return HttpResponse.json([CONTACT(page === '2' ? 2 : 1)], { headers: { 'X-Pages': '2' } });
      })
    );

    const result = await loadContacts(CHAR_ID);

    expect(result.needsReauth).toBe(false);
    expect(result.cached?.data.map((c) => c.contact_id)).toEqual([1, 2]);
  });

  it('falls back to cache offline', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'contacts',
      value: [CONTACT(1)],
      fetchedAt: 9,
    });
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/contacts`, () => HttpResponse.error())
    );

    const result = await loadContacts(CHAR_ID);

    expect(result.needsReauth).toBe(false);
    expect(result.cached).toEqual({
      data: [CONTACT(1)],
      fetchedAt: new Date(9),
      fromCache: true,
      truncated: false,
    });
  });

  it('reports needsReauth when the contacts scope was revoked (403) and nothing is cached', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/contacts`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );

    const result = await loadContacts(CHAR_ID);

    expect(result.needsReauth).toBe(true);
    expect(result.cached).toBeNull();
  });
});

describe('loadContactLabels', () => {
  const URL = `${ESI_BASE_URL}/characters/${CHAR_ID}/contacts/labels`;

  it('maps label ids to names', async () => {
    server.use(
      http.get(URL, () =>
        HttpResponse.json([
          { label_id: 1, label_name: 'Trade' },
          { label_id: 2, label_name: 'Blues' },
        ])
      )
    );

    const labels = await loadContactLabels(CHAR_ID);

    expect([...labels]).toEqual([
      [1, 'Trade'],
      [2, 'Blues'],
    ]);
  });

  it.each([403, 404, 500])('is empty, not an error, on a %i', async (status) => {
    server.use(http.get(URL, () => new HttpResponse(null, { status })));

    expect((await loadContactLabels(CHAR_ID)).size).toBe(0);
  });

  it('is empty on a network failure', async () => {
    server.use(http.get(URL, () => HttpResponse.error()));

    expect((await loadContactLabels(CHAR_ID)).size).toBe(0);
  });
});

describe('contactLabelNames', () => {
  const labels = new Map([
    [1, 'Trade'],
    [2, 'Blues'],
  ]);

  it('names each label in the contact order and drops unknown ids', () => {
    expect(contactLabelNames({ label_ids: [2, 9, 1] }, labels)).toEqual(['Blues', 'Trade']);
  });

  it('is empty for an unlabelled contact', () => {
    expect(contactLabelNames({}, labels)).toEqual([]);
  });
});

describe('loadOrgContacts', () => {
  beforeEach(async () => {
    await db.tokens.clear();
    useAuthFailure.getState().dismiss();
  });

  it("reads the corporation's and the alliance's lists", async () => {
    await db.tokens.put({
      characterId: CHAR_ID,
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 60_000,
      scopes: ['esi-corporations.read_contacts.v1', 'esi-alliances.read_contacts.v1'],
    });
    server.use(
      http.get(`${ESI_BASE_URL}/corporations/70/contacts`, () =>
        HttpResponse.json([{ contact_id: 5, contact_type: 'corporation', standing: 5 }])
      ),
      http.get(`${ESI_BASE_URL}/alliances/71/contacts`, () =>
        HttpResponse.json([{ contact_id: 6, contact_type: 'alliance', standing: -10 }])
      )
    );
    expect(await loadOrgContacts(CHAR_ID, 'corporation', 70)).toEqual([
      { contact_id: 5, contact_type: 'corporation', standing: 5 },
    ]);
    expect(await loadOrgContacts(CHAR_ID, 'alliance', 71)).toEqual([
      { contact_id: 6, contact_type: 'alliance', standing: -10 },
    ]);
  });

  it('is empty, with no reconnect banner, when ESI refuses', async () => {
    await db.tokens.put({
      characterId: CHAR_ID,
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 60_000,
      scopes: ['esi-corporations.read_contacts.v1'],
    });
    server.use(
      http.get(`${ESI_BASE_URL}/corporations/70/contacts`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    expect(await loadOrgContacts(CHAR_ID, 'corporation', 70)).toEqual([]);
    expect(useAuthFailure.getState().failure).toBeNull();
  });

  it('does not call ESI when the stored grant lacks the scope', async () => {
    const seen = vi.fn();
    server.use(
      http.get(`${ESI_BASE_URL}/alliances/71/contacts`, () => {
        seen();
        return HttpResponse.json([]);
      })
    );
    await db.tokens.put({
      characterId: CHAR_ID,
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 60_000,
      scopes: ['esi-characters.read_contacts.v1'],
    });
    expect(await loadOrgContacts(CHAR_ID, 'alliance', 71)).toEqual([]);
    expect(seen).not.toHaveBeenCalled();
  });
});
