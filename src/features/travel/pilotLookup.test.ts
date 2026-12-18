import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  postUniverseIds: vi.fn(),
  getCharacterPublicInfo: vi.fn(),
  loadPublicCharacterInfo: vi.fn(),
  resolveAffiliations: vi.fn(),
  affiliationFetchedAt: vi.fn(),
  resolveNames: vi.fn(),
  searchMailRecipients: vi.fn(),
}));

vi.mock('@/esi/endpoints', () => ({
  postUniverseIds: mocks.postUniverseIds,
  getCharacterPublicInfo: mocks.getCharacterPublicInfo,
}));
vi.mock('@/features/character/publicInfoData', () => ({
  loadPublicCharacterInfoWithAge: mocks.loadPublicCharacterInfo,
}));
vi.mock('@/features/character/affiliations', () => ({
  resolveAffiliations: mocks.resolveAffiliations,
  affiliationFetchedAt: mocks.affiliationFetchedAt,
}));
vi.mock('@/features/character/names', () => ({ resolveNames: mocks.resolveNames }));
vi.mock('@/features/character/mailRecipientSearch', () => ({
  searchMailRecipients: mocks.searchMailRecipients,
}));

import { EsiError } from '@/esi/errors';
import {
  loadPilotProfile,
  pilotAge,
  resolvePilotByName,
  searchBoxSeed,
  searchPilots,
} from './pilotLookup';

describe('pilotAge', () => {
  it('counts whole years to the last anniversary, then the days since', () => {
    expect(pilotAge('2005-06-08T18:24:00Z', new Date('2026-09-30T00:00:00Z'))).toEqual({
      years: 21,
      days: 113,
    });
  });

  it('is zero years before the first anniversary', () => {
    expect(pilotAge('2026-09-01T00:00:00Z', new Date('2026-09-30T12:00:00Z'))).toEqual({
      years: 0,
      days: 29,
    });
  });

  it('turns over on the anniversary itself', () => {
    expect(pilotAge('2020-03-15T10:00:00Z', new Date('2026-03-15T10:00:00Z'))).toEqual({
      years: 6,
      days: 0,
    });
    expect(pilotAge('2020-03-15T10:00:00Z', new Date('2026-03-15T09:59:00Z'))).toEqual({
      years: 5,
      days: 364,
    });
  });

  it('is null for an unreadable or future birthday', () => {
    expect(pilotAge('nope', new Date())).toBeNull();
    expect(pilotAge('2030-01-01T00:00:00Z', new Date('2026-01-01T00:00:00Z'))).toBeNull();
  });
});

describe('resolvePilotByName', () => {
  beforeEach(() => vi.resetAllMocks());

  it('resolves an exact name through the public ids lookup', async () => {
    mocks.postUniverseIds.mockResolvedValue({ characters: [{ id: 42, name: 'Some Pilot' }] });
    expect(await resolvePilotByName('  some pilot ')).toEqual({
      characterId: 42,
      name: 'Some Pilot',
    });
    expect(mocks.postUniverseIds).toHaveBeenCalledWith(['some pilot'], { signal: undefined });
  });

  it('is null when no character has that name', async () => {
    mocks.postUniverseIds.mockResolvedValue({ systems: [{ id: 1, name: 'Jita' }] });
    expect(await resolvePilotByName('Jita')).toBeNull();
  });

  it('never asks for a blank name', async () => {
    expect(await resolvePilotByName('   ')).toBeNull();
    expect(mocks.postUniverseIds).not.toHaveBeenCalled();
  });
});

const INFO_AT = new Date('2026-10-14T08:00:00Z');
const AFFILIATION_AT = new Date('2026-10-15T09:30:00Z');

describe('loadPilotProfile', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.affiliationFetchedAt.mockResolvedValue(null);
  });

  it('joins public info with the live affiliation and its names', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue({
      info: {
        character_id: 42,
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
        security_status: -2.345,
      },
      fetchedAt: INFO_AT,
    });
    mocks.resolveAffiliations.mockResolvedValue(
      new Map([[42, { character_id: 42, corporation_id: 200, alliance_id: 300 }]])
    );
    mocks.resolveNames.mockResolvedValue(
      new Map([
        [200, 'New Corp'],
        [300, 'Some Alliance'],
      ])
    );
    expect(await loadPilotProfile(42)).toEqual({
      characterId: 42,
      name: 'Some Pilot',
      birthday: '2010-01-01T00:00:00Z',
      corporationId: 200,
      corporationName: 'New Corp',
      allianceId: 300,
      allianceName: 'Some Alliance',
      securityStatus: -2.345,
      achievement: { score: 0, titleId: null },
      fetchedAt: INFO_AT,
    });
    expect(mocks.resolveNames).toHaveBeenCalledWith([200, 300]);
  });

  it('carries the achievement score and title from the cached public record', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue({
      info: {
        character_id: 42,
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
        achievement_score: 1240,
        character_title_id: 'title-uuid',
      },
      fetchedAt: INFO_AT,
    });
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.resolveNames.mockResolvedValue(new Map());
    expect(await loadPilotProfile(42)).toMatchObject({
      achievement: { score: 1240, titleId: 'title-uuid' },
    });
  });

  it('carries them from the direct read when the cached loader came back empty', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue(null);
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.getCharacterPublicInfo.mockResolvedValue({
      data: {
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
        achievement_score: 85,
      },
    });
    mocks.resolveNames.mockResolvedValue(new Map());
    expect(await loadPilotProfile(42)).toMatchObject({
      achievement: { score: 85, titleId: null },
    });
  });

  it('leaves security status null when ESI omits it', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue({
      info: {
        character_id: 42,
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
      },
      fetchedAt: INFO_AT,
    });
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.resolveNames.mockResolvedValue(new Map());
    expect(await loadPilotProfile(42)).toMatchObject({ securityStatus: null });
  });

  it('falls back to the public record when no affiliation came back', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue({
      info: {
        character_id: 42,
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
      },
      fetchedAt: INFO_AT,
    });
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.resolveNames.mockResolvedValue(new Map());
    expect(await loadPilotProfile(42)).toMatchObject({
      corporationId: 100,
      corporationName: null,
      allianceId: null,
      allianceName: null,
    });
  });

  it('reports the affiliation read as the data age, the part that moves, when there is one', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue({
      info: {
        character_id: 42,
        name: 'Some Pilot',
        birthday: '2010-01-01T00:00:00Z',
        corporation_id: 100,
      },
      fetchedAt: INFO_AT,
    });
    mocks.resolveAffiliations.mockResolvedValue(
      new Map([[42, { character_id: 42, corporation_id: 200 }]])
    );
    mocks.affiliationFetchedAt.mockResolvedValue(AFFILIATION_AT);
    mocks.resolveNames.mockResolvedValue(new Map());
    expect((await loadPilotProfile(42))?.fetchedAt).toEqual(AFFILIATION_AT);
  });

  it('is null when ESI knows no such character', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue(null);
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.getCharacterPublicInfo.mockRejectedValue(new EsiError(404, 'Character not found'));
    expect(await loadPilotProfile(42)).toBeNull();
  });

  it('rejects, rather than calling the pilot unknown, when ESI could not be reached', async () => {
    mocks.loadPublicCharacterInfo.mockResolvedValue(null);
    mocks.resolveAffiliations.mockResolvedValue(new Map());
    mocks.getCharacterPublicInfo.mockRejectedValue(new EsiError(0, 'timeout'));
    await expect(loadPilotProfile(42)).rejects.toThrow('timeout');
  });
});

describe('searchBoxSeed', () => {
  const resolved = { characterId: 7, name: 'Ada' };

  it('seeds the name of a pilot that just resolved', () => {
    expect(searchBoxSeed({ resolved, seededId: null, typing: false })).toBe('Ada');
  });

  it('seeds again when Back or Forward lands on another pilot', () => {
    expect(searchBoxSeed({ resolved, seededId: 3, typing: false })).toBe('Ada');
  });

  it('does nothing before the pilot resolves', () => {
    expect(searchBoxSeed({ resolved: null, seededId: null, typing: false })).toBeNull();
  });

  it('does nothing for a pilot already seeded or chosen', () => {
    expect(searchBoxSeed({ resolved, seededId: 7, typing: false })).toBeNull();
  });

  it('never overwrites a user who is typing', () => {
    expect(searchBoxSeed({ resolved, seededId: null, typing: true })).toBeNull();
  });
});

describe('searchPilots', () => {
  beforeEach(() => vi.resetAllMocks());

  const MERO = { characterId: 42, name: 'Mero Otichoda' };
  const signal = new AbortController().signal;

  it('finds an exact name without a logged-in character', async () => {
    mocks.postUniverseIds.mockResolvedValue({ characters: [{ id: 42, name: 'Mero Otichoda' }] });
    expect(await searchPilots('Mero Otichoda', signal, null)).toEqual([MERO]);
    expect(mocks.searchMailRecipients).not.toHaveBeenCalled();
  });

  it('adds partial-name matches from the active character, exact match first and no repeats', async () => {
    mocks.postUniverseIds.mockResolvedValue({ characters: [{ id: 42, name: 'Mero Otichoda' }] });
    mocks.searchMailRecipients.mockResolvedValue([
      { characterId: 7, name: 'Mero Otichoda Jr' },
      MERO,
    ]);
    expect(await searchPilots('Mero Otichoda', signal, 9)).toEqual([
      MERO,
      { characterId: 7, name: 'Mero Otichoda Jr' },
    ]);
    expect(mocks.searchMailRecipients).toHaveBeenCalledWith(9, 'Mero Otichoda', signal);
  });

  it('finds a partial name when no pilot has exactly that name', async () => {
    mocks.postUniverseIds.mockResolvedValue({});
    mocks.searchMailRecipients.mockResolvedValue([MERO]);
    expect(await searchPilots('Mero Oti', signal, 9)).toEqual([MERO]);
  });

  it('still answers with the exact match when the partial search fails', async () => {
    mocks.postUniverseIds.mockResolvedValue({ characters: [{ id: 42, name: 'Mero Otichoda' }] });
    mocks.searchMailRecipients.mockRejectedValue(new Error('403'));
    expect(await searchPilots('Mero Otichoda', signal, 9)).toEqual([MERO]);
  });

  it('rejects when the exact lookup fails, so a failure is never read as no pilot', async () => {
    mocks.postUniverseIds.mockRejectedValue(new Error('offline'));
    await expect(searchPilots('Mero Otichoda', signal, null)).rejects.toThrow('offline');
  });
});
