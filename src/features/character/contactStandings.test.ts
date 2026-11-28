import { describe, it, expect } from 'vitest';
import type { CharacterAffiliation, CharacterContact } from '@/esi/endpoints';
import {
  buildContactStandingIndex,
  characterStanding,
  effectiveStanding,
} from './contactStandings';
import { standingBand } from '@/engine/standings';

function contact(
  contactId: number,
  contactType: CharacterContact['contact_type'],
  standing: number,
  extra: Partial<CharacterContact> = {}
): CharacterContact {
  return { contact_id: contactId, contact_type: contactType, standing, ...extra };
}

describe('standingBand', () => {
  it.each([
    [-10, 'red'],
    [-5, 'orange'],
    [0, 'neutral'],
    [5, 'blue'],
    [10, 'blue'],
  ] as const)('puts %d in %s', (value, band) => {
    expect(standingBand(value)).toBe(band);
  });

  it('bands in-between values by the nearest ESI step', () => {
    expect(standingBand(-7.4)).toBe('orange');
    expect(standingBand(-7.5)).toBe('red');
    expect(standingBand(-0.1)).toBe('orange');
    expect(standingBand(2.4)).toBe('neutral');
    expect(standingBand(2.5)).toBe('blue');
  });
});

describe('buildContactStandingIndex', () => {
  it('keys entries by type as well as id, so a corp and a pilot sharing an id do not collide', () => {
    const index = buildContactStandingIndex({
      personal: [contact(7, 'character', 10), contact(7, 'corporation', -10)],
    });
    expect(effectiveStanding(index, { characterId: 7 })?.standing).toBe(10);
    expect(effectiveStanding(index, { corporationId: 7 })?.standing).toBe(-10);
  });

  it('keeps the first entry when ESI repeats an id, rather than letting a duplicate win', () => {
    const index = buildContactStandingIndex({
      personal: [contact(1, 'character', 10), contact(1, 'character', -10)],
    });
    expect(effectiveStanding(index, { characterId: 1 })?.standing).toBe(10);
  });
});

describe('effectiveStanding', () => {
  const target = { characterId: 1, corporationId: 2, allianceId: 3, factionId: 4 };

  it('is null when no tier of the target is on any list', () => {
    const index = buildContactStandingIndex({ personal: [contact(9, 'character', 10)] });
    expect(effectiveStanding(index, target)).toBeNull();
  });

  it('reports the entry that supplied the standing, and whose list it is on', () => {
    const entry = contact(1, 'character', 10, { is_blocked: true });
    expect(effectiveStanding(buildContactStandingIndex({ personal: [entry] }), target)).toEqual({
      standing: 10,
      band: 'blue',
      source: 'character',
      sourceId: 1,
      owner: 'personal',
      inherited: false,
      contact: entry,
    });
  });

  it("uses your corporation's and your alliance's lists when you have no entry", () => {
    expect(
      effectiveStanding(
        buildContactStandingIndex({ corporation: [contact(2, 'corporation', 5)] }),
        target
      )
    ).toMatchObject({ standing: 5, source: 'corporation', owner: 'corporation', inherited: true });
    expect(
      effectiveStanding(
        buildContactStandingIndex({ alliance: [contact(1, 'character', -10)] }),
        target
      )
    ).toMatchObject({ standing: -10, source: 'character', owner: 'alliance', inherited: true });
  });

  it("counts the target's faction", () => {
    expect(
      effectiveStanding(
        buildContactStandingIndex({ personal: [contact(4, 'faction', -5)] }),
        target
      )
    ).toMatchObject({ standing: -5, source: 'faction' });
  });

  it('shows the highest blue over any red, whoever set them', () => {
    const index = buildContactStandingIndex({
      personal: [contact(1, 'character', -10)],
      corporation: [contact(2, 'corporation', 5)],
      alliance: [contact(3, 'alliance', 10)],
    });
    expect(effectiveStanding(index, target)).toMatchObject({
      standing: 10,
      source: 'alliance',
      owner: 'alliance',
    });
  });

  it('shows the worst red when no entry is blue', () => {
    const index = buildContactStandingIndex({
      personal: [contact(1, 'character', -5)],
      corporation: [contact(2, 'corporation', -10)],
    });
    expect(effectiveStanding(index, target)).toMatchObject({ standing: -10, owner: 'corporation' });
  });

  it('shows a red over an explicit neutral, and keeps a neutral entry distinct from none', () => {
    const index = buildContactStandingIndex({
      personal: [contact(1, 'character', 0)],
      alliance: [contact(3, 'alliance', -5)],
    });
    expect(effectiveStanding(index, target)?.standing).toBe(-5);
    expect(
      effectiveStanding(
        buildContactStandingIndex({ personal: [contact(2, 'corporation', 0)] }),
        target
      )
    ).toMatchObject({ standing: 0, band: 'neutral', source: 'corporation' });
  });

  it('prefers your own, most specific entry on a tie', () => {
    expect(
      effectiveStanding(
        buildContactStandingIndex({
          personal: [contact(3, 'alliance', 10)],
          corporation: [contact(1, 'character', 10)],
        }),
        target
      )
    ).toMatchObject({ source: 'alliance', owner: 'personal' });
    expect(
      effectiveStanding(
        buildContactStandingIndex({
          corporation: [contact(3, 'alliance', 5), contact(1, 'character', 5)],
        }),
        target
      )
    ).toMatchObject({ source: 'character', owner: 'corporation' });
  });
});

describe('characterStanding', () => {
  it('matches a personal contact entry with no affiliation needed at all', () => {
    const index = buildContactStandingIndex({ personal: [contact(500001, 'character', 10)] });
    expect(characterStanding(index, 500001, new Map())).toMatchObject({
      standing: 10,
      source: 'character',
    });
  });

  it("folds in the target's resolved corp so a stranger's corp entry still matches", () => {
    const index = buildContactStandingIndex({ corporation: [contact(2, 'corporation', -10)] });
    const affiliations = new Map<number, CharacterAffiliation>([
      [500001, { character_id: 500001, corporation_id: 2 }],
    ]);
    expect(characterStanding(index, 500001, affiliations)).toMatchObject({
      standing: -10,
      source: 'corporation',
      owner: 'corporation',
      inherited: true,
    });
  });

  it('returns null for an id with neither a personal entry nor a resolved affiliation', () => {
    const index = buildContactStandingIndex({ personal: [contact(2, 'corporation', -10)] });
    expect(characterStanding(index, 500001, new Map())).toBeNull();
  });
});
