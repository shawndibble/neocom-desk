import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import type { CharacterBlueprint } from '@/esi/endpoints';
import { EMPTY_RIG_FIT } from '@/engine/industry/types';
import { DEFAULT_ACTIVITY_FACILITY_DEFAULTS, DEFAULT_FACILITY_DEFAULTS } from './facilityDefaults';
import { DEFAULT_REACTION_FACILITY_DEFAULTS } from './reactionFacilityDefaults';
import type { BlueprintCatalogEntry } from './blueprintCatalog';
import { fallbackFacility, mostRecentlyUpdatedPlan, newBuildPlan } from './newBuildPlan';
import { matchesPlanSeed } from './planSeed';

function entry(activity: 'manufacturing' | 'reaction' = 'manufacturing'): BlueprintCatalogEntry {
  return {
    blueprintTypeID: 638,
    blueprint: {
      name: 'Rifter Blueprint',
      time: 1200,
      materials: [],
      products: [],
      skills: [],
      activity,
    },
    productTypeID: 587,
    productName: 'Rifter',
    productNameLower: 'rifter',
  };
}

function owned(overrides: Partial<CharacterBlueprint> = {}): CharacterBlueprint {
  return {
    item_id: 1,
    type_id: 638,
    location_id: 60003760,
    location_flag: 'Hangar',
    quantity: 1,
    material_efficiency: 10,
    time_efficiency: 20,
    runs: -1,
    ...overrides,
  } as CharacterBlueprint;
}

function plan(overrides: Partial<BuildPlanRecord> & { id: string }): BuildPlanRecord {
  return {
    characterId: 1,
    name: 'Plan',
    blueprintTypeID: 638,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    rigLevel: 'none',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: 0,
    ...overrides,
  };
}

describe('fallbackFacility', () => {
  it('never offers a facility that cannot host the activity', () => {
    expect(fallbackFacility('manufacturing')).toBe('npcStation');
    expect(fallbackFacility('reaction')).toBe('athanor');
  });
});

describe('mostRecentlyUpdatedPlan', () => {
  it('returns null when the character has no plans', () => {
    expect(mostRecentlyUpdatedPlan(undefined)).toBeNull();
    expect(mostRecentlyUpdatedPlan([])).toBeNull();
  });

  it('picks the newest plan', () => {
    const newest = plan({ id: 'b', updatedAt: 500 });
    expect(mostRecentlyUpdatedPlan([plan({ id: 'a', updatedAt: 100 }), newest])).toBe(newest);
  });

  it('skips Invention Plans, whose lab rigs would leak into a new Build Plan', () => {
    const build = plan({ id: 'a', updatedAt: 100 });
    const invention = plan({
      id: 'b',
      updatedAt: 500,
      invention: { copyFirst: true, copiesWanted: 1 },
    });
    expect(mostRecentlyUpdatedPlan([build, invention])).toBe(build);
    expect(mostRecentlyUpdatedPlan([invention])).toBeNull();
  });

  it('keeps the first of a tie, which is why Fit Import stamps its hull newer', () => {
    const first = plan({ id: 'a', updatedAt: 100 });
    const second = plan({ id: 'b', updatedAt: 100 });
    expect(mostRecentlyUpdatedPlan([first, second])).toBe(first);
  });
});

describe('newBuildPlan — assumed ME and TE', () => {
  it('quotes a blueprint the character does not own at the assumed ME', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedMe: 2,
    });
    expect(created.me).toBe(2);
  });

  it('still quotes an owned blueprint at its real research', () => {
    const created = newBuildPlan(1, entry(), owned(), null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedMe: 2,
    });
    expect(created.me).toBe(10);
    expect(created.te).toBe(20);
  });

  it('defaults to unresearched when no assumption is given', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS);
    expect(created.me).toBe(0);
    expect(created.te).toBe(0);
  });

  it('quotes a blueprint the character does not own at the assumed TE (#634)', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedMe: 2,
      assumedTe: 4,
    });
    expect(created.me).toBe(2);
    expect(created.te).toBe(4);
  });

  it('still quotes an owned blueprint at its real TE', () => {
    const created = newBuildPlan(1, entry(), owned(), null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedMe: 2,
      assumedTe: 4,
    });
    expect(created.te).toBe(20);
  });

  it('assumes ME and TE independently', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedTe: 4,
    });
    expect(created.me).toBe(0);
    expect(created.te).toBe(4);
  });
});

describe('newBuildPlan — default runs, as the in-game Industry window picks them', () => {
  it("starts an owned BPC at the copy's remaining runs", () => {
    const created = newBuildPlan(1, entry(), owned({ runs: 150 }), null);
    expect(created.runs).toBe(150);
  });

  it('starts an owned BPO at 1 run', () => {
    const created = newBuildPlan(1, entry(), owned({ runs: -1 }), null);
    expect(created.runs).toBe(1);
  });

  it('starts at 1 run when no blueprint is owned', () => {
    const created = newBuildPlan(1, entry(), null, null);
    expect(created.runs).toBe(1);
  });

  it("lets the caller's runs beat the copy's remaining runs", () => {
    const created = newBuildPlan(
      1,
      entry(),
      owned({ runs: 150 }),
      null,
      DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
      { runs: 7 }
    );
    expect(created.runs).toBe(7);
  });
});

describe('newBuildPlan — overrides', () => {
  it('takes runs, group and timestamp from the caller', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      runs: 20,
      buildGroupId: 'g1',
      updatedAt: 12345,
    });
    expect(created.runs).toBe(20);
    expect(created.buildGroupId).toBe('g1');
    expect(created.updatedAt).toBe(12345);
  });

  it('omits buildGroupId entirely for an ungrouped plan', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS);
    expect('buildGroupId' in created).toBe(false);
  });

  it('seeds buildHere from the caller — Opportunities carrying its auto-picked materials into a new plan', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      buildHere: [502, 501],
    });
    expect(created.buildHere).toEqual([502, 501]);
  });

  it('omits buildHere entirely when nothing was auto-picked', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS);
    expect('buildHere' in created).toBe(false);
  });
});

describe('newBuildPlan — carried defaults', () => {
  const BADIVEFI_AZBEL = {
    facility: 'azbel',
    rigFit: ['meT1', 'none', 'none'],
    facilityTaxPct: 4,
    security: 'nullsec',
    buildSystemId: 30003888,
    buildSystemName: 'Badivefi',
    buildLocationId: 1035466617946,
    buildLocationName: 'Badivefi - K2-18 b R&D',
    setOnPlanPage: true,
  } as const;

  it('carries hub and price basis from the last plan, but not its location, once a plan page set one', () => {
    const previous = plan({
      id: 'p',
      facility: 'raitaru',
      rigLevel: 't1',
      hubId: 'amarr',
      materialPriceBasis: 'buy',
      materialPricePct: 90,
      buildSystemId: 30000142,
      buildSystemName: 'Jita',
      buildLocationId: 60003760,
    });
    const created = newBuildPlan(1, entry(), null, previous, {
      manufacturing: { ...DEFAULT_FACILITY_DEFAULTS, setOnPlanPage: true },
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created.hubId).toBe('amarr');
    expect(created.materialPriceBasis).toBe('buy');
    expect(created.materialPricePct).toBe(90);
    expect(created.facility).toBe('npcStation');
    expect(created.rigFit).toEqual(EMPTY_RIG_FIT);
    expect(created.security).toBe('highsec');
    expect('buildSystemId' in created).toBe(false);
    expect('buildLocationId' in created).toBe(false);
  });

  it('starts at the remembered location, build system and picked place included', () => {
    const previous = plan({ id: 'p', facility: 'raitaru', hubId: 'amarr' });
    const created = newBuildPlan(1, entry(), null, previous, {
      manufacturing: BADIVEFI_AZBEL,
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created).toMatchObject({
      facility: 'azbel',
      rigFit: ['meT1', 'none', 'none'],
      facilityTaxPct: 4,
      security: 'nullsec',
      buildSystemId: 30003888,
      buildSystemName: 'Badivefi',
      buildLocationId: 1035466617946,
      buildLocationName: 'Badivefi - K2-18 b R&D',
      hubId: 'amarr',
    });
  });

  it('carries the last plan’s whole location until a plan page has set one (upgrade path)', () => {
    const previous = plan({
      id: 'p',
      facility: 'raitaru',
      rigLevel: 't1',
      facilityTaxPct: 3,
      security: 'lowsec',
      hubId: 'amarr',
      buildSystemId: 30002813,
      buildSystemName: 'Tama',
      buildLocationId: 1035466617946,
      buildLocationName: 'Tama - Sosala Raitaru',
    });
    const created = newBuildPlan(1, entry(), null, previous, {
      manufacturing: { facility: 'azbel', rigFit: EMPTY_RIG_FIT, facilityTaxPct: null },
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created).toMatchObject({
      facility: 'raitaru',
      rigFit: ['meT1', 'teT1', 'none'],
      facilityTaxPct: 3,
      security: 'lowsec',
      buildSystemId: 30002813,
      buildSystemName: 'Tama',
      buildLocationId: 1035466617946,
      buildLocationName: 'Tama - Sosala Raitaru',
    });
  });

  it('takes an unmarked record when the last plan runs the other activity', () => {
    const previous = plan({ id: 'p', facility: 'athanor', buildSystemId: 1, buildSystemName: 'X' });
    const created = newBuildPlan(1, entry(), null, previous, {
      manufacturing: { facility: 'azbel', rigFit: EMPTY_RIG_FIT, facilityTaxPct: 5 },
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created.facility).toBe('azbel');
    expect(created.facilityTaxPct).toBe(5);
    expect('buildSystemId' in created).toBe(false);
  });

  it('starts in highsec when the remembered record names no band', () => {
    const created = newBuildPlan(1, entry(), null, null, {
      manufacturing: { facility: 'azbel', rigFit: EMPTY_RIG_FIT, facilityTaxPct: null },
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created.facility).toBe('azbel');
    expect(created.security).toBe('highsec');
    expect('buildSystemId' in created).toBe(false);
  });

  it('refuses a facility from a plan of the other activity', () => {
    const previous = plan({ id: 'p', facility: 'raitaru' });
    const created = newBuildPlan(
      1,
      entry('reaction'),
      null,
      previous,
      DEFAULT_ACTIVITY_FACILITY_DEFAULTS
    );
    expect(created.facility).toBe('athanor');
    expect(created.rigFit).toEqual(EMPTY_RIG_FIT);
  });
});

describe('newBuildPlan — a default per activity', () => {
  const RIGGED_TATARA = {
    facility: 'tatara',
    rigFit: ['meT2', 'teT1', 'none'],
    facilityTaxPct: 2,
  } as const;
  const RIGGED_AZBEL = {
    facility: 'azbel',
    rigFit: ['meT1', 'none', 'none'],
    facilityTaxPct: 5,
  } as const;

  it('starts a reaction plan at the reaction default, not the manufacturing one', () => {
    const created = newBuildPlan(1, entry('reaction'), null, null, {
      manufacturing: RIGGED_AZBEL,
      reaction: RIGGED_TATARA,
    });
    expect(created.facility).toBe('tatara');
    expect(created.rigFit).toEqual(['meT2', 'teT1', 'none']);
    expect(created.facilityTaxPct).toBe(2);
  });

  it('starts a manufacturing plan at the manufacturing default, untouched by the reaction one', () => {
    const created = newBuildPlan(1, entry('manufacturing'), null, null, {
      manufacturing: RIGGED_AZBEL,
      reaction: RIGGED_TATARA,
    });
    expect(created.facility).toBe('azbel');
    expect(created.rigFit).toEqual(['meT1', 'none', 'none']);
    expect(created.facilityTaxPct).toBe(5);
  });

  it('takes a plan-page default over the most recent plan of the same activity', () => {
    const previous = plan({ id: 'p', facility: 'athanor', rigLevel: 'none', facilityTaxPct: 9 });
    const created = newBuildPlan(1, entry('reaction'), null, previous, {
      manufacturing: DEFAULT_FACILITY_DEFAULTS,
      reaction: { ...RIGGED_TATARA, setOnPlanPage: true },
    });
    expect(created.facility).toBe('tatara');
    expect(created.facilityTaxPct).toBe(2);
  });

  it('falls back when a default names a facility its own activity cannot host', () => {
    const created = newBuildPlan(1, entry('manufacturing'), null, null, {
      manufacturing: RIGGED_TATARA,
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created.facility).toBe('npcStation');
    expect(created.rigFit).toEqual(EMPTY_RIG_FIT);
  });

  it('carries none of a refused default’s location either', () => {
    const created = newBuildPlan(1, entry('manufacturing'), null, null, {
      manufacturing: {
        ...RIGGED_TATARA,
        security: 'lowsec',
        buildSystemId: 30002053,
        buildSystemName: 'Hek',
        buildLocationId: 1022734985679,
      },
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    });
    expect(created.facility).toBe('npcStation');
    expect(created.security).toBe('highsec');
    expect('buildSystemId' in created).toBe(false);
    expect('buildLocationId' in created).toBe(false);
  });
});

describe('newBuildPlan — seeded ME/TE (#637)', () => {
  it('opens at the seeded research, over an owned copy at different research', () => {
    const created = newBuildPlan(1, entry(), owned(), null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      me: 4,
      te: 12,
      runs: 5,
    });
    expect(created.me).toBe(4);
    expect(created.te).toBe(12);
    expect(created.runs).toBe(5);
  });

  it('opens at the seeded research over the assumed-ME and assumed-TE preferences', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      assumedMe: 2,
      assumedTe: 4,
      me: 0,
      te: 0,
      runs: 1,
    });
    expect(created.me).toBe(0);
    expect(created.te).toBe(0);
  });

  it('writes the seed back verbatim, so a seeded plan matches its own seed', () => {
    const seed = { me: 7, te: 14, runs: 3 };
    const created = newBuildPlan(1, entry(), owned(), null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      ...seed,
      assumedMe: 2,
      assumedTe: 4,
    });
    expect(matchesPlanSeed(created, seed)).toBe(true);
  });

  it('takes the name the caller supplies, so a seeded plan is tellable apart', () => {
    const created = newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS, {
      name: 'Rifter 10/20 ×5',
    });
    expect(created.name).toBe('Rifter 10/20 ×5');
  });

  it('still names a plan after its product when the caller supplies nothing', () => {
    expect(newBuildPlan(1, entry(), null, null, DEFAULT_ACTIVITY_FACILITY_DEFAULTS).name).toBe(
      'Rifter'
    );
  });
});
