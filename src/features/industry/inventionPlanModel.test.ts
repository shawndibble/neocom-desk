import { describe, expect, it } from 'vitest';
import type { InventionPlanSettings } from '@/db';
import type { SkillLevels } from '@/engine/industry/types';
import { chanceOfAtLeast } from '@/engine/industry/invention';
import { inventionPlanTierRow } from './blueprintAcquisitionSources';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { InventionPlanRecord } from './inventionPlan';
import {
  inventionCostIndexMissing,
  inventionInventors,
  inventionPlanModel,
  isComparableAsk,
  type InventionInventorInput,
  type InventionPlanModelInput,
} from './inventionPlanModel';
import type { InventionMarket, InventionRecipeInfo } from './inventionSources';

const T1_BP = 1000;
const T2_BP = 2000;
const T2_PRODUCT = 2001;
const DATACORE_A = 20418;
const DATACORE_B = 20424;
const ATTAINMENT = 34202;
const PROCESS = 34205;

const RECIPE: InventionRecipeInfo = {
  t1BlueprintTypeID: T1_BP,
  baseProbability: 0.34,
  baseRuns: 10,
  copyTime: 600,
  inventionTime: 6000,
  datacores: [
    { typeID: DATACORE_A, quantity: 8 },
    { typeID: DATACORE_B, quantity: 8 },
  ],
  scienceSkills: [
    { typeID: 11452, name: 'Mechanical Engineering' },
    { typeID: 11445, name: 'Minmatar Starship Engineering' },
  ],
  encryptionSkill: { typeID: 21791, name: 'Minmatar Encryption Methods' },
};

const MARKET: InventionMarket = {
  recipeFor: (id) => (id === T2_BP ? RECIPE : null),
  decryptors: [
    {
      typeID: ATTAINMENT,
      name: 'Attainment Decryptor',
      probabilityMultiplier: 1.8,
      me: -1,
      te: 4,
      runs: 4,
    },
    {
      typeID: PROCESS,
      name: 'Process Decryptor',
      probabilityMultiplier: 1.1,
      me: 3,
      te: 6,
      runs: 0,
    },
  ],
  unitPriceFor: () => null,
};

const CATALOG = {
  byBlueprintTypeID: new Map([
    [T1_BP, { blueprint: { materials: [{ typeID: 34, quantity: 100 }], products: [] } }],
    [
      T2_BP,
      {
        blueprint: {
          name: 'T2',
          time: 1,
          materials: [{ typeID: 35, quantity: 1_000 }],
          products: [{ typeID: T2_PRODUCT, quantity: 1 }],
        },
      },
    ],
  ]),
} as unknown as Pick<BlueprintCatalog, 'byBlueprintTypeID'>;

const SKILLS = { 11452: 4, 11445: 4, 21791: 3 };

function inventor(overrides: Partial<InventionInventorInput> = {}): InventionInventorInput {
  return {
    characterId: 1,
    name: 'Aria',
    skills: SKILLS,
    freeScienceSlots: 5,
    maxScienceSlots: 9,
    ...overrides,
  };
}

function plan(settings: Partial<InventionPlanSettings> = {}): InventionPlanRecord {
  return {
    id: 'p1',
    characterId: 1,
    name: 'T2 Blueprint copy',
    blueprintTypeID: T2_BP,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: 0,
    invention: { copyFirst: true, copiesWanted: 1, ...settings },
  };
}

function input(overrides: Partial<InventionPlanModelInput> = {}): InventionPlanModelInput {
  return {
    plan: plan(),
    catalog: CATALOG,
    market: MARKET,
    snapshot: {
      adjustedPrices: { 34: 10, 35: 1_000 },
      copyingCostIndex: 0.05,
      inventionCostIndex: 0.1,
      regionalTaxPct: 0,
      hubPrices: {
        [DATACORE_A]: 285_000,
        [DATACORE_B]: 262_000,
        [ATTAINMENT]: 3_900_000,
        [PROCESS]: 500_000,
        35: 1_000,
      },
      hubBuyPrices: {},
    },
    inventors: [inventor()],
    ownedBlueprints: [{ type_id: T1_BP, runs: -1 }],
    ...overrides,
  };
}

describe('inventionPlanModel', () => {
  it('needs the recipe, both blueprints and the prices', () => {
    expect(inventionPlanModel(input({ snapshot: null }))).toBeNull();
    expect(inventionPlanModel(input({ plan: { ...plan(), blueprintTypeID: 9 } }))).toBeNull();
  });

  it('defaults to the fewest attempts giving 85% for the copies wanted', () => {
    const model = inventionPlanModel(input())!;
    expect(model.chanceOfWanted).toBeGreaterThanOrEqual(0.85);
    const fewer = model.inventors.map((r) => ({ chance: r.chance, attempts: r.attempts - 1 }));
    expect(chanceOfAtLeast(1, fewer)).toBeLessThan(0.85);
    expect(model.attempts).toBe(model.inventors[0]!.attempts);
  });

  it('shows the hero’s cost per copy on the decryptor row it uses', () => {
    const model = inventionPlanModel(input())!;
    expect(model.using.costPerCopy).toBeCloseTo(model.costs.expectedPerCopy!, 2);
    expect(model.decryptors.filter((d) => d.using)).toHaveLength(1);
    expect(model.decryptors.find((d) => d.auto)?.decryptorTypeID).toBe(model.autoDecryptorTypeID);
  });

  it('ranks for building on cost per run plus the ME material delta', () => {
    const model = inventionPlanModel(input())!;
    const scores = model.decryptors.map((d) => d.score);
    expect(scores).toEqual([...scores].sort((a, b) => a! - b!));
    expect(model.decryptorPicked).toBe(false);
    expect(model.using.auto).toBe(true);
  });

  it('uses a picked decryptor, or none, over Auto', () => {
    const picked = inventionPlanModel(input({ plan: plan({ decryptorTypeID: PROCESS }) }))!;
    expect(picked.using.decryptorTypeID).toBe(PROCESS);
    expect(picked.decryptorPicked).toBe(true);
    const none = inventionPlanModel(input({ plan: plan({ decryptorTypeID: null }) }))!;
    expect(none.using.decryptorTypeID).toBeNull();
    expect(none.inputs.map((l) => l.kind)).toEqual(['datacore', 'datacore']);
  });

  it('lists datacores and the decryptor for every attempt, with Have and Price from the plan', () => {
    const model = inventionPlanModel(
      input({
        plan: {
          ...plan({ decryptorTypeID: ATTAINMENT, attempts: { 1: 3 } }),
          materialSourcing: { [DATACORE_A]: { ownedQuantity: 10, overridePrice: 200_000 } },
        },
      })
    )!;
    expect(model.attempts).toBe(3);
    expect(model.attemptsOverridden).toBe(true);
    const [a, b, decryptor] = model.inputs;
    expect(a).toMatchObject({
      typeID: DATACORE_A,
      quantity: 24,
      ownedQuantity: 10,
      remainingQuantity: 14,
      unitPrice: 200_000,
      marketPrice: 285_000,
      lineCost: 2_800_000,
    });
    expect(b).toMatchObject({ typeID: DATACORE_B, quantity: 24, lineCost: 24 * 262_000 });
    expect(decryptor).toMatchObject({ kind: 'decryptor', typeID: ATTAINMENT, quantity: 3 });
  });

  it('charges a copy job per attempt only when copying first', () => {
    const copying = inventionPlanModel(input({ plan: plan({ attempts: { 1: 4 } }) }))!;
    expect(copying.jobs.map((j) => j.kind)).toEqual(['copy', 'invention']);
    expect(copying.jobs[0]!.fee).toBeCloseTo(copying.jobs[0]!.feeEach! * 4, 6);
    expect(copying.seconds.copy).toBeGreaterThan(0);
    const held = inventionPlanModel(
      input({ plan: plan({ attempts: { 1: 4 }, copyFirst: false }) })
    )!;
    expect(held.jobs.map((j) => j.kind)).toEqual(['invention']);
    expect(held.seconds.copy).toBe(0);
  });

  it('prices both science jobs at the plan’s cost index override', () => {
    const at = (costIndexOverridePct?: number) =>
      inventionPlanModel(
        input({ plan: { ...plan({ attempts: { 1: 1 } }), costIndexOverridePct } })
      )!.jobs.map((j) => j.feeEach!);
    const [copyEsi, inventionEsi] = at();
    const [copyOverride, inventionOverride] = at(10);
    expect(copyOverride - copyEsi).toBeCloseTo(20 * (0.1 - 0.05), 6);
    expect(inventionOverride).toBeCloseTo(inventionEsi, 6);
  });

  it('flags a missing T1 original instead of dropping the copy fee', () => {
    const model = inventionPlanModel(input({ ownedBlueprints: [] }))!;
    expect(model.ownsT1Original).toBe(false);
    expect(model.costs.perAttempt).not.toBeNull();
  });

  it('splits attempts across inventors and runs them in parallel slots', () => {
    const model = inventionPlanModel(
      input({
        inventors: [
          inventor({ characterId: 1, freeScienceSlots: 1 }),
          inventor({ characterId: 2, name: 'Kira', freeScienceSlots: 1 }),
        ],
        plan: plan({ copiesWanted: 2 }),
      })
    )!;
    expect(model.inventors.every((r) => r.attempts > 0)).toBe(true);
    expect(model.expectedCopies).toBeCloseTo(
      model.inventors.reduce((s, r) => s + r.attempts * r.chance, 0),
      9
    );
    expect(model.chanceRange).not.toBeNull();
  });

  it('ranks for selling on comparable asks per run, and reads the margin at your price', () => {
    const model = inventionPlanModel(
      input({
        plan: { ...plan({ rankFor: 'sell' }), productSalePrice: 30_000_000 },
        comparableAsks: [
          { me: 2, runs: 10, price: 30_000_000 },
          { me: 1, runs: 14, price: 31_500_000 },
        ],
      })
    )!;
    expect(model.rankFor).toBe('sell');
    expect(model.decryptors.at(-1)?.score).toBeNull();
    expect(model.sale).toMatchObject({
      pricePerCopy: 30_000_000,
      lowestAsk: 30_000_000,
      askCount: 1,
    });
    expect(model.sale.marginPerCopy).toBeCloseTo(30_000_000 - model.costs.expectedPerCopy!, 2);
  });
});

describe('comparable asks', () => {
  it('are the same ME with runs within half either way of the tier', () => {
    const tier = { me: 2, runs: 10 };
    expect(isComparableAsk({ me: 2, runs: 10 }, tier)).toBe(true);
    expect(isComparableAsk({ me: 2, runs: 5 }, tier)).toBe(true);
    expect(isComparableAsk({ me: 2, runs: 15 }, tier)).toBe(true);
    expect(isComparableAsk({ me: 2, runs: 4 }, tier)).toBe(false);
    expect(isComparableAsk({ me: 2, runs: 16 }, tier)).toBe(false);
    expect(isComparableAsk({ me: 3, runs: 10 }, tier)).toBe(false);
  });

  it('alone drive the sell score, the lowest ask and its count, per copy at the tier runs', () => {
    const model = inventionPlanModel(
      input({
        plan: plan({ rankFor: 'sell', decryptorTypeID: null }),
        comparableAsks: [
          { me: 2, runs: 10, price: 30_000_000 },
          { me: 2, runs: 12, price: 33_600_000 },
          { me: 2, runs: 1, price: 1_000_000 },
          { me: 4, runs: 10, price: 2_000_000 },
        ],
      })
    )!;
    expect(model.using.decryptorTypeID).toBeNull();
    expect(model.sale.lowestAsk).toBeCloseTo(28_000_000, 2);
    expect(model.sale.askCount).toBe(2);
    expect(model.using.score).toBeCloseTo(2_800_000 - model.using.costPerRun!, 2);
  });
});

describe('the Blueprint picker and the Invention Plan page', () => {
  it('resolve the same Using tier for an Auto sell plan once asks are in', () => {
    const sellPlan = plan({ rankFor: 'sell' });
    const asks = [{ me: 1, runs: 14, price: 140_000_000 }];
    const withAsks = inventionPlanModel(input({ plan: sellPlan, comparableAsks: asks }))!;
    const withoutAsks = inventionPlanModel(input({ plan: sellPlan }))!;
    expect(withAsks.using.decryptorTypeID).toBe(ATTAINMENT);
    expect(withoutAsks.using.decryptorTypeID).not.toBe(ATTAINMENT);
    const row = inventionPlanTierRow(sellPlan, withAsks);
    expect(row).toMatchObject({
      me: withAsks.using.me,
      runs: withAsks.using.runs,
      price: withAsks.costs.expectedPerCopy,
    });
  });
});

describe('inventionInventors', () => {
  const SLOT_SKILLS = {
    massProduction: 0,
    advancedMassProduction: 0,
    laboratoryOperation: 4,
    advancedLaboratoryOperation: 2,
    massReactions: 0,
    advancedMassReactions: 0,
  };
  const characters = [
    { characterId: 1, name: 'Aria' },
    { characterId: 2, name: 'Bex' },
    { characterId: 3, name: 'Cal' },
  ];
  const skills = new Map<number, SkillLevels>([
    [1, SKILLS],
    [2, { 11452: 5, 11445: 5, 21791: 5 }],
    [3, { 11452: 0 }],
  ]);

  it('keeps trained Characters and the plan owner, with free science slots', () => {
    const rows = inventionInventors({
      recipe: RECIPE,
      characters,
      skillsByCharacter: skills,
      slots: {
        loadedAtMs: 1_000,
        characters: [
          {
            characterId: 2,
            skills: SLOT_SKILLS,
            jobs: [
              { activityId: 8, endMs: 2_000 },
              { activityId: 8, endMs: 500 },
              { activityId: 1, endMs: 2_000 },
            ],
          },
        ],
      },
      ownerId: 3,
    });
    expect(rows).toEqual([
      { characterId: 1, name: 'Aria', skills: SKILLS, freeScienceSlots: 1, maxScienceSlots: 1 },
      {
        characterId: 2,
        name: 'Bex',
        skills: { 11452: 5, 11445: 5, 21791: 5 },
        freeScienceSlots: 6,
        maxScienceSlots: 7,
      },
      {
        characterId: 3,
        name: 'Cal',
        skills: { 11452: 0 },
        freeScienceSlots: 1,
        maxScienceSlots: 1,
      },
    ]);
  });

  it('drops an untrained Character who does not own the plan, and one with no skills yet', () => {
    const rows = inventionInventors({
      recipe: RECIPE,
      characters,
      skillsByCharacter: new Map([[3, { 11452: 0 }]]),
      slots: null,
      ownerId: 1,
    });
    expect(rows).toEqual([]);
  });
});

describe('inventionCostIndexMissing', () => {
  const at = (copying: number | null, invention: number | null) => ({
    copyingCostIndex: copying,
    inventionCostIndex: invention,
  });

  it('is missing when the invention index is, or the copying index when copying first', () => {
    expect(inventionCostIndexMissing(at(0.01, 0.02), true)).toBe(false);
    expect(inventionCostIndexMissing(at(0.01, null), false)).toBe(true);
    expect(inventionCostIndexMissing(at(null, 0.02), true)).toBe(true);
    expect(inventionCostIndexMissing(at(null, 0.02), false)).toBe(false);
  });

  it('is not missing before the market loads or for a blueprint that cannot be invented', () => {
    expect(inventionCostIndexMissing(null, true)).toBe(false);
  });
});
