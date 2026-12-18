import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import { db, type TokenRecord } from '@/db';
import { CORE_GRANT, DEFAULT_ON_GROUPS, SCOPES, revokedScopes, scopesForGroup } from '@/esi/scopes';
import { CUSTOMIZE_SELECTION_KEY } from '@/features/permissions/customizeSelection';
import { completeLogin } from '@/auth/session';
import { setLoginReturnTo, takeLoginReturnTo } from '@/auth/loginReturnTo';
import { useActiveCharacter } from '@/stores/activeCharacter';

const { assignLocation } = vi.hoisted(() => ({ assignLocation: vi.fn<(url: string) => void>() }));
vi.mock('./navigation', () => ({ assignLocation }));

import {
  beginAddCharacterLogin,
  beginCustomizedAddCharacterLogin,
  beginAlertsLogin,
  beginEveLogin,
  retryLastLogin,
} from './loginFlow';

const CHAR_ID = 2112625428;
const OTHER_CHAR_ID = 90000001;
const EXTRA_SCOPE = 'esi-ui.open_window.v1';

function requestedScopes(): string[] {
  const url = new URL(assignLocation.mock.calls.at(-1)![0]);
  return (url.searchParams.get('scope') ?? '').split(' ').filter(Boolean);
}

async function seedGrant(characterId: number, scopes: string[] | undefined): Promise<void> {
  await db.tokens.put({
    characterId,
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 600_000,
    ...(scopes === undefined ? {} : { scopes }),
  } as TokenRecord);
}

function b64url(s: string): string {
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

mswServer(
  http.post('https://login.eveonline.com/v2/oauth/token', () => {
    const payload = {
      sub: `CHARACTER:EVE:${CHAR_ID}`,
      name: 'CCP Alpha',
      owner: 'owner-hash-1',
      exp: Math.floor(Date.now() / 1000) + 1200,
      scp: requestedScopes(),
    };
    return HttpResponse.json({
      access_token: `${b64url(JSON.stringify({ alg: 'RS256' }))}.${b64url(JSON.stringify(payload))}.sig`,
      token_type: 'Bearer',
      expires_in: 1199,
      refresh_token: 'refresh-rotated',
    });
  })
);

beforeEach(async () => {
  sessionStorage.clear();
  assignLocation.mockClear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  await db.tokens.clear();
  await db.characters.clear();
  await db.esiCache.clear();
  await db.settings.clear();
});

describe('beginAddCharacterLogin', () => {
  it('sends the base SCOPES when no character has logged in yet', async () => {
    await beginAddCharacterLogin();

    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('asks for every read Permission, the corp one included, and no write one (#6102)', async () => {
    await beginAddCharacterLogin();

    const requested = new Set(requestedScopes());
    for (const group of ['corp', 'structureMarkets', 'killmails', 'mercenaryDens'] as const) {
      for (const scope of scopesForGroup(group)) expect(requested.has(scope), scope).toBe(true);
    }
    for (const group of ['mailSend', 'openWindow'] as const) {
      for (const scope of scopesForGroup(group)) expect(requested.has(scope), scope).toBe(false);
    }
  });

  it('does NOT inherit another character’s wider grant', async () => {
    await seedGrant(OTHER_CHAR_ID, [...SCOPES, EXTRA_SCOPE]);

    await beginAddCharacterLogin();

    expect(requestedScopes()).not.toContain(EXTRA_SCOPE);
  });

  it('does NOT inherit the ACTIVE character’s grant either', async () => {
    await seedGrant(CHAR_ID, [...SCOPES, EXTRA_SCOPE]);
    useActiveCharacter.setState({ activeCharacterId: CHAR_ID, hydrated: true });

    await beginAddCharacterLogin();

    expect(requestedScopes()).not.toContain(EXTRA_SCOPE);
  });

  it('ignores a LEGACY token record with no scopes field', async () => {
    await seedGrant(CHAR_ID, undefined);
    useActiveCharacter.setState({ activeCharacterId: CHAR_ID, hydrated: true });

    await beginAddCharacterLogin();

    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('end to end: a widened grant re-running the BASE login keeps its cache', async () => {
    await db.characters.put({
      characterId: CHAR_ID,
      name: 'CCP Alpha',
      ownerHash: 'owner-hash-1',
      addedAt: 1,
    });
    await seedGrant(CHAR_ID, [...SCOPES, EXTRA_SCOPE]);
    await db.esiCache.put({ characterId: CHAR_ID, key: 'skills', value: 'mine', fetchedAt: 1 });

    await beginAddCharacterLogin();
    const state = new URL(assignLocation.mock.calls.at(-1)![0]).searchParams.get('state')!;
    await completeLogin({ code: 'good-code', state });

    expect((await db.esiCache.get([CHAR_ID, 'skills']))?.value).toBe('mine');
    expect((await db.tokens.get(CHAR_ID))?.scopes).not.toContain(EXTRA_SCOPE);
  });
});

describe('beginEveLogin: re-auth for a known character', () => {
  it('unions with THAT character’s stored grant, so a re-auth is never a narrowing', async () => {
    await seedGrant(CHAR_ID, [...SCOPES, EXTRA_SCOPE]);

    await beginEveLogin({ characterId: CHAR_ID });

    const requested = requestedScopes();
    expect(requested).toContain(EXTRA_SCOPE);
    expect(revokedScopes([...SCOPES, EXTRA_SCOPE], requested)).toEqual([]);
  });

  it('unions with that character ONLY, never with an alt’s grant', async () => {
    await seedGrant(CHAR_ID, [...SCOPES]);
    await seedGrant(OTHER_CHAR_ID, [...SCOPES, EXTRA_SCOPE]);

    await beginEveLogin({ characterId: CHAR_ID });

    expect(requestedScopes()).not.toContain(EXTRA_SCOPE);
  });

  it('fills every default-on gap in one trip for a character with no stored grant (#6102)', async () => {
    await beginEveLogin({ characterId: CHAR_ID });

    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('leaves out a Permission the player unticked in Customize', async () => {
    await db.settings.put({
      key: CUSTOMIZE_SELECTION_KEY,
      value: { groups: DEFAULT_ON_GROUPS.filter((group) => group !== 'killmails') },
    });

    await beginEveLogin({ characterId: CHAR_ID });

    const requested = new Set(requestedScopes());
    for (const scope of scopesForGroup('killmails'))
      expect(requested.has(scope), scope).toBe(false);
    for (const scope of scopesForGroup('corp')) expect(requested.has(scope), scope).toBe(true);
  });

  it('never fills a Write to EVE Permission, even one ticked in Customize', async () => {
    await db.settings.put({
      key: CUSTOMIZE_SELECTION_KEY,
      value: { groups: [...DEFAULT_ON_GROUPS, 'openWindow'] },
    });

    await beginEveLogin({ characterId: CHAR_ID });

    expect(requestedScopes()).not.toContain(EXTRA_SCOPE);
  });

  it('defaults to the ACTIVE character, so a bare re-auth is not a narrowing', async () => {
    await seedGrant(CHAR_ID, [...SCOPES, EXTRA_SCOPE]);
    useActiveCharacter.setState({ activeCharacterId: CHAR_ID, hydrated: true });

    await beginEveLogin();

    expect(requestedScopes()).toContain(EXTRA_SCOPE);
  });

  it('sends the base set when there is no active character to default to', async () => {
    await seedGrant(CHAR_ID, [...SCOPES, EXTRA_SCOPE]);

    await beginEveLogin();

    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('lets an explicit characterId win over the active one', async () => {
    await seedGrant(CHAR_ID, [...SCOPES]);
    await seedGrant(OTHER_CHAR_ID, [...SCOPES, EXTRA_SCOPE]);
    useActiveCharacter.setState({ activeCharacterId: CHAR_ID, hydrated: true });

    await beginEveLogin({ characterId: OTHER_CHAR_ID });

    expect(requestedScopes()).toContain(EXTRA_SCOPE);
  });
});

describe('post-login landing', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('beginEveLogin remembers the page it was pressed on, query and hash included', async () => {
    window.history.replaceState(null, '', '/industry/jobs?tab=history#top');

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    expect(takeLoginReturnTo()).toBe('/industry/jobs?tab=history#top');
  });

  it('beginEveLogin does not remember /callback itself', async () => {
    window.history.replaceState(null, '', '/callback?code=abc&state=def');

    await beginEveLogin({ characterId: CHAR_ID });

    expect(takeLoginReturnTo()).toBeNull();
  });

  it('beginEveLogin does not remember a protocol-relative path', async () => {
    window.history.replaceState(null, '', `${window.location.origin}//evil.example/x`);

    await beginEveLogin({ characterId: CHAR_ID });

    expect(takeLoginReturnTo()).toBeNull();
  });

  it('beginAddCharacterLogin leaves the landing alone', async () => {
    window.history.replaceState(null, '', '/settings');

    await beginAddCharacterLogin();

    expect(takeLoginReturnTo()).toBeNull();
  });

  it('Add Character drops a landing an abandoned grant left behind', async () => {
    window.history.replaceState(null, '', '/industry');
    await beginEveLogin({ characterId: CHAR_ID });
    window.history.replaceState(null, '', '/characters');

    await beginAddCharacterLogin();

    expect(takeLoginReturnTo()).toBeNull();
  });

  it('Customize Add Character drops it too', async () => {
    setLoginReturnTo('/industry');
    window.history.replaceState(null, '', '/characters');

    await beginCustomizedAddCharacterLogin([]);

    expect(takeLoginReturnTo()).toBeNull();
  });

  it('Add Character from /login keeps the landing a Fitting Share Link stashed (#1544)', async () => {
    setLoginReturnTo('/ships/fittings?f=abc');
    window.history.replaceState(null, '', '/login');

    await beginAddCharacterLogin();

    expect(takeLoginReturnTo()).toBe('/ships/fittings?f=abc');
  });

  it('Add Character from a Share Link page keeps the page it stashed (#3075)', async () => {
    setLoginReturnTo('/pilot-lookup?share=abc');
    window.history.replaceState(null, '', '/share/abc');

    await beginAddCharacterLogin();

    expect(takeLoginReturnTo()).toBe('/pilot-lookup?share=abc');
  });

  it('a retry restarts the landing clock along with the new Pending Login', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      window.history.replaceState(null, '', '/settings');
      await beginEveLogin({ characterId: CHAR_ID });
      vi.setSystemTime(Date.now() + 10 * 60_000);

      expect(await retryLastLogin()).toBe(true);
      vi.setSystemTime(Date.now() + 10 * 60_000);

      expect(takeLoginReturnTo()).toBe('/settings');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('beginCustomizedAddCharacterLogin', () => {
  it('sends only the Core Grant when every Permission is unchecked (Select none)', async () => {
    await beginCustomizedAddCharacterLogin([]);

    expect(requestedScopes().sort()).toEqual([...CORE_GRANT].sort());
  });

  it('sends exactly SCOPES when every default-on Permission is checked (Select all default)', async () => {
    const { DEFAULT_ON_GROUPS } = await import('@/esi/scopes');
    await beginCustomizedAddCharacterLogin(DEFAULT_ON_GROUPS);

    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('omits an unchecked Permission’s scopes entirely', async () => {
    const { DEFAULT_ON_GROUPS } = await import('@/esi/scopes');
    const withoutWalletAndMail = DEFAULT_ON_GROUPS.filter(
      (group) => group !== 'wallet' && group !== 'mail'
    );

    await beginCustomizedAddCharacterLogin(withoutWalletAndMail);

    const requested = new Set(requestedScopes());
    for (const scope of scopesForGroup('wallet')) expect(requested.has(scope), scope).toBe(false);
    for (const scope of scopesForGroup('mail')) expect(requested.has(scope), scope).toBe(false);
  });

  it('can ask for an opt-in group too (e.g. corp), since Customize offers every Permission', async () => {
    await beginCustomizedAddCharacterLogin(['corp']);

    const requested = new Set(requestedScopes());
    for (const scope of scopesForGroup('corp')) expect(requested.has(scope), scope).toBe(true);
  });

  it('does not inherit any stored character’s grant', async () => {
    await seedGrant(OTHER_CHAR_ID, [...SCOPES, EXTRA_SCOPE]);

    await beginCustomizedAddCharacterLogin([]);

    expect(requestedScopes()).not.toContain(EXTRA_SCOPE);
  });

  it('end to end: the stored grant carries no scope from an unchecked Permission (AC 3)', async () => {
    const { DEFAULT_ON_GROUPS } = await import('@/esi/scopes');
    const withoutWalletAndMail = DEFAULT_ON_GROUPS.filter(
      (group) => group !== 'wallet' && group !== 'mail'
    );

    await beginCustomizedAddCharacterLogin(withoutWalletAndMail);
    const state = new URL(assignLocation.mock.calls.at(-1)![0]).searchParams.get('state')!;
    await completeLogin({ code: 'good-code', state });

    const stored = (await db.tokens.get(CHAR_ID))?.scopes ?? [];
    for (const scope of scopesForGroup('wallet')) expect(stored, scope).not.toContain(scope);
    for (const scope of scopesForGroup('mail')) expect(stored, scope).not.toContain(scope);
  });
});

describe('beginEveLogin: requesting a scope group', () => {
  it('asks for the named group and every other default-on gap, minus what Customize unticked (#6102)', async () => {
    await seedGrant(CHAR_ID, [...CORE_GRANT, ...scopesForGroup('wallet')]);
    await db.settings.put({
      key: CUSTOMIZE_SELECTION_KEY,
      value: { groups: DEFAULT_ON_GROUPS.filter((group) => group !== 'contracts') },
    });

    await beginEveLogin({ characterId: CHAR_ID, groups: ['mail'] });

    const requested = new Set(requestedScopes());
    for (const group of ['wallet', 'mail', 'assets', 'corp', 'killmails'] as const) {
      for (const scope of scopesForGroup(group)) expect(requested.has(scope), scope).toBe(true);
    }
    for (const scope of CORE_GRANT) expect(requested.has(scope), scope).toBe(true);
    for (const scope of scopesForGroup('contracts'))
      expect(requested.has(scope), scope).toBe(false);
  });

  it('still asks for a named group the player unticked in Customize, since they just pressed for it', async () => {
    await db.settings.put({ key: CUSTOMIZE_SELECTION_KEY, value: { groups: [] } });

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    const requested = new Set(requestedScopes());
    for (const scope of scopesForGroup('corp')) expect(requested.has(scope), scope).toBe(true);
    for (const scope of scopesForGroup('wallet')) expect(requested.has(scope), scope).toBe(false);
  });

  it('honours a choice stored before #6102: the formerly opt-in Permissions are filled, an unticked one is not', async () => {
    await db.settings.put({
      key: CUSTOMIZE_SELECTION_KEY,
      value: DEFAULT_ON_GROUPS.filter(
        (group) => group !== 'wallet' && group !== 'corp' && group !== 'killmails'
      ),
    });

    await beginEveLogin({ characterId: CHAR_ID });

    const requested = new Set(requestedScopes());
    for (const scope of scopesForGroup('wallet')) expect(requested.has(scope), scope).toBe(false);
    for (const scope of scopesForGroup('corp')) expect(requested.has(scope), scope).toBe(true);
    for (const scope of scopesForGroup('killmails')) expect(requested.has(scope), scope).toBe(true);
  });

  it('adds every scope in the group to the Core Grant', async () => {
    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    const requested = new Set(requestedScopes());
    for (const scope of CORE_GRANT) expect(requested.has(scope), scope).toBe(true);
    for (const scope of scopesForGroup('corp')) expect(requested.has(scope), scope).toBe(true);
  });

  it('keeps the character’s existing grant alongside the new group', async () => {
    const ALREADY_GRANTED = 'esi-corporations.track_members.v1';
    await seedGrant(CHAR_ID, [...SCOPES, ALREADY_GRANTED]);

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    expect(requestedScopes()).toContain(ALREADY_GRANTED);
  });

  it('sends each scope once, however many sources contribute it', async () => {
    await seedGrant(CHAR_ID, [...SCOPES, ...scopesForGroup('corp')]);

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    const requested = requestedScopes();
    expect(requested).toEqual([...new Set(requested)]);
  });

  it('end to end: granting the group widens the stored grant and purges no cache (AC 2)', async () => {
    await db.characters.put({
      characterId: CHAR_ID,
      name: 'CCP Alpha',
      ownerHash: 'owner-hash-1',
      addedAt: 1,
    });
    await seedGrant(CHAR_ID, [...SCOPES]);
    await db.esiCache.put({ characterId: CHAR_ID, key: 'skills', value: 'mine', fetchedAt: 1 });

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });
    const state = new URL(assignLocation.mock.calls.at(-1)![0]).searchParams.get('state')!;
    await completeLogin({ code: 'good-code', state });

    expect((await db.esiCache.get([CHAR_ID, 'skills']))?.value).toBe('mine');
    const stored = (await db.tokens.get(CHAR_ID))?.scopes ?? [];
    for (const scope of scopesForGroup('corp')) expect(stored, scope).toContain(scope);
  });
});

describe('beginEveLogin: a broken Dexie', () => {
  it('still fills the default-on gaps when the stored grant cannot be read', async () => {
    const get = vi.spyOn(db.tokens, 'get').mockRejectedValue(new Error('store closed'));

    await beginEveLogin({ characterId: CHAR_ID });

    get.mockRestore();
    expect(requestedScopes().sort()).toEqual([...SCOPES].sort());
  });

  it('falls back to the Core Grant when the Customize choice cannot be read either', async () => {
    const tokens = vi.spyOn(db.tokens, 'get').mockRejectedValue(new Error('store closed'));
    const settings = vi.spyOn(db.settings, 'get').mockRejectedValue(new Error('store closed'));

    await beginEveLogin({ characterId: CHAR_ID });

    tokens.mockRestore();
    settings.mockRestore();
    expect(requestedScopes().sort()).toEqual([...CORE_GRANT].sort());
  });

  it('still asks for a requested group when the stored grant cannot be read', async () => {
    const get = vi.spyOn(db.tokens, 'get').mockRejectedValue(new Error('store closed'));

    await beginEveLogin({ characterId: CHAR_ID, groups: ['corp'] });

    get.mockRestore();
    expect(requestedScopes()).toEqual(expect.arrayContaining([...scopesForGroup('corp')]));
  });
});

describe('beginAlertsLogin', () => {
  const NOTIFICATIONS = 'esi-characters.read_notifications.v1';
  const LOCATION = 'esi-location.read_location.v1';
  const MAIL = 'esi-mail.read_mail.v1';
  const known = (nearby: number[] | null, mail: number[] | null) =>
    Promise.all([
      nearby &&
        db.settings.put({ key: 'alertsNearby', value: { supported: true, characterIds: nearby } }),
      mail &&
        db.settings.put({ key: 'alertsMail', value: { supported: true, characterIds: mail } }),
    ]);

  it('asks for notifications alone from a server that takes neither extra', async () => {
    await beginAlertsLogin(CHAR_ID);
    expect(requestedScopes()).toEqual([NOTIFICATIONS]);
  });

  it('never asks for mail on a plain press, even once the server takes it', async () => {
    await known([], []);
    await beginAlertsLogin(CHAR_ID);
    expect(requestedScopes().sort()).toEqual([LOCATION, NOTIFICATIONS].sort());
  });

  it('asks for mail when the walk includes it, keeping the location the Character already had', async () => {
    await known([CHAR_ID], []);
    await beginAlertsLogin(CHAR_ID, { mail: true });
    expect(requestedScopes().sort()).toEqual([LOCATION, MAIL, NOTIFICATIONS].sort());
  });

  it('keeps a Character’s mail through a re-authorization', async () => {
    await known([], [CHAR_ID]);
    await beginAlertsLogin(CHAR_ID);
    expect(requestedScopes().sort()).toEqual([LOCATION, MAIL, NOTIFICATIONS].sort());
  });

  it('leaves the location out when the player left it out, unless the grant already holds it', async () => {
    await known([], []);
    await beginAlertsLogin(CHAR_ID, { nearby: false });
    expect(requestedScopes()).toEqual([NOTIFICATIONS]);
    await known([CHAR_ID], []);
    await beginAlertsLogin(CHAR_ID, { nearby: false });
    expect(requestedScopes().sort()).toEqual([LOCATION, NOTIFICATIONS].sort());
  });

  it('asks for the fleet permission alone when the Character has no Alerts, and keeps the others when it does', async () => {
    await beginAlertsLogin(CHAR_ID, { nearby: false, notifications: false, fleet: true });
    expect(requestedScopes()).toEqual(['esi-fleets.read_fleet.v1']);
    await known([], [CHAR_ID]);
    await beginAlertsLogin(CHAR_ID, { nearby: false, fleet: true });
    expect(requestedScopes().sort()).toEqual(
      [MAIL, NOTIFICATIONS, 'esi-fleets.read_fleet.v1'].sort()
    );
  });

  it('keeps a Character’s fleet permission when Alerts is turned on or re-authorized later', async () => {
    await db.settings.put({
      key: 'alertsFleet',
      value: { supported: true, characterIds: [CHAR_ID] },
    });
    await beginAlertsLogin(CHAR_ID, { nearby: false });
    expect(requestedScopes().sort()).toEqual([NOTIFICATIONS, 'esi-fleets.read_fleet.v1'].sort());
  });

  it('does not ask for mail another Character has, nor before the server takes it', async () => {
    await known(null, [OTHER_CHAR_ID]);
    await beginAlertsLogin(CHAR_ID);
    expect(requestedScopes()).toEqual([NOTIFICATIONS]);
    await beginAlertsLogin(CHAR_ID, { mail: true });
    expect(requestedScopes().sort()).toEqual([MAIL, NOTIFICATIONS].sort());
    await db.settings.clear();
    await beginAlertsLogin(CHAR_ID, { mail: true });
    expect(requestedScopes()).toEqual([NOTIFICATIONS]);
  });
});
