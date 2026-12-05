import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import { EMPTY_RIG_FIT } from '@/engine/industry/types';
import type { BlueprintCatalogEntry } from './blueprintCatalog';
import { isInventionPlan } from './inventionPlan';
import { newInventionPlan } from './newInventionPlan';

const T2_ENTRY: BlueprintCatalogEntry = {
  blueprintTypeID: 12_006,
  blueprint: {
    name: 'Ishtar Blueprint',
    time: 1200,
    materials: [],
    products: [],
    skills: [],
    activity: 'manufacturing',
  },
  productTypeID: 12_005,
  productName: 'Ishtar',
  productNameLower: 'ishtar',
};

function plan(overrides: Partial<BuildPlanRecord> & { id: string }): BuildPlanRecord {
  return {
    characterId: 1,
    name: 'Plan',
    blueprintTypeID: 638,
    runs: 10,
    me: 10,
    te: 20,
    facility: 'raitaru',
    rigFit: ['meT2', 'teT2', 'none'],
    security: 'lowsec',
    hubId: 'jita',
    buildGroupId: 'g1',
    updatedAt: 0,
    ...overrides,
  };
}

describe('newInventionPlan', () => {
  it('makes an Invention Plan for the T2 blueprint with the settings given', () => {
    const made = newInventionPlan(1, T2_ENTRY, [], {
      name: 'Ishtar Blueprint copy',
      decryptorTypeID: 34_208,
      feedsPlanId: 'b1',
    });
    expect(isInventionPlan(made)).toBe(true);
    expect(made).toMatchObject({
      characterId: 1,
      name: 'Ishtar Blueprint copy',
      blueprintTypeID: 12_006,
      runs: 1,
      invention: {
        copyFirst: true,
        copiesWanted: 1,
        decryptorTypeID: 34_208,
        feedsPlanId: 'b1',
      },
    });
    expect(made.invention).not.toHaveProperty('attempts');
  });

  it('takes a Build Plan’s location but never its engineering rigs or group', () => {
    const made = newInventionPlan(1, T2_ENTRY, [plan({ id: 'b' })], { name: 'copy' });
    expect(made).toMatchObject({ facility: 'raitaru', security: 'lowsec' });
    expect(made.rigFit).toEqual(EMPTY_RIG_FIT);
    expect(made.buildGroupId).toBeUndefined();
  });

  it('takes the latest Invention Plan’s location and lab rigs first', () => {
    const earlier = plan({
      id: 'i',
      facility: 'azbel',
      rigFit: ['labT1', 'none', 'none'],
      invention: { copyFirst: false, copiesWanted: 3 },
      updatedAt: 1,
    });
    const made = newInventionPlan(1, T2_ENTRY, [plan({ id: 'b', updatedAt: 5 }), earlier], {
      name: 'copy',
    });
    expect(made.facility).toBe('azbel');
    expect(made.rigFit).toEqual(['labT1', 'none', 'none']);
    expect(made.invention.decryptorTypeID).toBeUndefined();
  });
});
