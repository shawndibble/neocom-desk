import { describe, expect, it } from 'vitest';
import { ARDEN, CAST } from './cast';
import { P_RHEA } from './pilots';
import { ALL_SCOPES, accessTokenFor, buildSeedPayload } from './seed';

const NOW = Date.UTC(2026, 11, 3, 20, 0, 0);
const tokenPayload = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;

describe('ALL_SCOPES', () => {
  it('has no duplicates', () => {
    expect(new Set(ALL_SCOPES).size).toBe(ALL_SCOPES.length);
    expect(ALL_SCOPES.length).toBeGreaterThan(0);
  });
});

describe('buildSeedPayload', () => {
  it('seeds the whole cast by default with the active character first in settings', () => {
    const payload = buildSeedPayload(
      { activeId: ARDEN.id, scopes: ['esi-skills.read_skills.v1'], settings: [] },
      NOW
    );
    expect(payload.characters.map((c) => c.characterId)).toEqual(CAST.map((c) => c.id));
    expect(payload.tokens).toHaveLength(CAST.length);
    expect(payload.settings[0]).toEqual({ key: 'activeCharacterId', value: ARDEN.id });
  });

  it('seeds only the pilots it is given, for a lean sign-in', () => {
    const payload = buildSeedPayload(
      { activeId: P_RHEA.id, scopes: ['a'], settings: [{ key: 'x', value: 1 }], pilots: [P_RHEA] },
      NOW
    );
    expect(payload.characters).toEqual([
      expect.objectContaining({
        characterId: P_RHEA.id,
        name: P_RHEA.name,
        ownerHash: 'WORLD-RHEA',
      }),
    ]);
    expect(payload.tokens.map((t) => t.characterId)).toEqual([P_RHEA.id]);
    expect(payload.settings.at(-1)).toEqual({ key: 'x', value: 1 });
  });

  it('dates the first sign-in before the scene time', () => {
    const payload = buildSeedPayload(
      { activeId: ARDEN.id, scopes: [], settings: [], pilots: [ARDEN] },
      NOW
    );
    expect(payload.characters[0]!.addedAt).toBeLessThan(NOW);
  });

  it('gives each token the requested scopes and a fake refresh token', () => {
    const payload = buildSeedPayload(
      { activeId: ARDEN.id, scopes: ['s1', 's2'], settings: [], pilots: [ARDEN] },
      NOW
    );
    expect(payload.tokens[0]).toMatchObject({
      characterId: ARDEN.id,
      refreshToken: `fake-refresh-${ARDEN.id}`,
      scopes: ['s1', 's2'],
    });
    expect(tokenPayload(accessTokenFor(ARDEN, ['s1']))).toMatchObject({
      sub: `CHARACTER:EVE:${ARDEN.id}`,
      owner: ARDEN.ownerHash,
      scp: ['s1'],
    });
  });
});
