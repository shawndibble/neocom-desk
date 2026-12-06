import { describe, expect, it } from 'vitest';
import {
  chanceOfAtLeast,
  defaultInventionAttempts,
  splitInventionAttempts,
  expectedCopies,
  INVENTED_BASE_ME,
  INVENTED_BASE_TE,
  inventionChance,
  inventionOffers,
  inventionQuote,
  meMaterialDeltaPerRun,
  rankInventionTiers,
  researchJobFee,
  scienceTimeMultiplier,
  type InventionQuoteInputs,
} from './invention';
import {
  EMPTY_RIG_FIT,
  FACILITY_PRESETS,
  LAB_RIG_KIND_OPTIONS,
  labRigBonusPct,
  SKILL_IDS,
  type FacilityContext,
} from './types';

const ATTAINMENT = {
  typeID: 34202,
  name: 'Attainment Decryptor',
  probabilityMultiplier: 1.8,
  me: -1,
  te: 4,
  runs: 4,
  unitPrice: 3_900_000,
};
const OPTIMIZED_ATTAINMENT = {
  typeID: 34207,
  name: 'Optimized Attainment Decryptor',
  probabilityMultiplier: 1.9,
  me: 1,
  te: -2,
  runs: 2,
  unitPrice: 2_400_000,
};

function inputs(overrides: Partial<InventionQuoteInputs> = {}): InventionQuoteInputs {
  return {
    baseProbability: 0.34,
    baseRuns: 10,
    skills: { science: [4, 4], encryption: 3 },
    datacores: [
      { typeID: 20418, quantity: 8, unitPrice: 285_000 },
      { typeID: 20424, quantity: 8, unitPrice: 262_000 },
    ],
    copyJobFee: 18_400,
    inventionJobFee: 525_600,
    decryptors: [ATTAINMENT, OPTIMIZED_ATTAINMENT],
    ...overrides,
  };
}

describe('inventionChance', () => {
  it('scales the base chance by the science and encryption skills', () => {
    expect(inventionChance(0.34, { science: [4, 4], encryption: 3 })).toBeCloseTo(0.456167, 6);
  });

  it('applies the decryptor multiplier on top', () => {
    expect(inventionChance(0.34, { science: [4, 4], encryption: 3 }, 1.8)).toBeCloseTo(0.8211, 6);
  });

  it('is the bare base chance with no skills trained', () => {
    expect(inventionChance(0.3, { science: [0, 0], encryption: 0 })).toBe(0.3);
  });

  it('never exceeds certainty', () => {
    expect(inventionChance(0.5, { science: [5, 5], encryption: 5 }, 1.9)).toBe(1);
  });
});

describe('inventionQuote', () => {
  it('prices the no-decryptor tier: attempt ÷ chance ÷ runs', () => {
    const quote = inventionQuote(inputs());
    expect(quote.datacoreCost).toBe(4_376_000);
    expect(quote.attemptCost).toBe(4_920_000);
    expect(quote.chance).toBeCloseTo(0.456167, 6);
    const none = quote.tiers[0]!;
    expect(none.decryptor).toBeNull();
    expect(none).toMatchObject({ me: INVENTED_BASE_ME, te: INVENTED_BASE_TE, runs: 10 });
    expect(none.attemptCost).toBe(4_920_000);
    expect(none.expectedCostPerCopy).toBeCloseTo(10_785_531.6, 1);
    expect(none.expectedCostPerRun).toBeCloseTo(1_078_553.16, 2);
  });

  it('prices a decryptor tier with its chance, ME/TE and runs', () => {
    const tier = inventionQuote(inputs()).tiers[1]!;
    expect(tier.decryptor?.typeID).toBe(34202);
    expect(tier.chance).toBeCloseTo(0.8211, 6);
    expect(tier).toMatchObject({ me: 1, te: 8, runs: 14 });
    expect(tier.attemptCost).toBe(8_820_000);
    expect(tier.expectedCostPerCopy).toBeCloseTo(10_741_687.98, 2);
    expect(tier.expectedCostPerRun).toBeCloseTo(767_263.43, 2);
  });

  it('prices a second decryptor tier the same way', () => {
    const tier = inventionQuote(inputs()).tiers[2]!;
    expect(tier.chance).toBeCloseTo(0.866717, 6);
    expect(tier).toMatchObject({ me: 3, te: 2, runs: 12 });
    expect(tier.attemptCost).toBe(7_320_000);
    expect(tier.expectedCostPerRun).toBeCloseTo(703_805.55, 2);
  });

  it('lists every datacore line with its cost', () => {
    expect(inventionQuote(inputs()).datacores).toEqual([
      { typeID: 20418, quantity: 8, unitPrice: 285_000, lineCost: 2_280_000 },
      { typeID: 20424, quantity: 8, unitPrice: 262_000, lineCost: 2_096_000 },
    ]);
  });

  it('leaves only an unpriced decryptor’s own tier unpriced', () => {
    const quote = inventionQuote(
      inputs({ decryptors: [{ ...ATTAINMENT, unitPrice: null }, OPTIMIZED_ATTAINMENT] })
    );
    expect(quote.tiers[0]!.expectedCostPerRun).not.toBeNull();
    expect(quote.tiers[1]!.attemptCost).toBeNull();
    expect(quote.tiers[1]!.expectedCostPerRun).toBeNull();
    expect(quote.tiers[2]!.expectedCostPerRun).not.toBeNull();
  });

  it('leaves every tier unpriced when a datacore has no price', () => {
    const quote = inventionQuote(
      inputs({
        datacores: [
          { typeID: 20418, quantity: 8, unitPrice: null },
          { typeID: 20424, quantity: 8, unitPrice: 262_000 },
        ],
      })
    );
    expect(quote.datacoreCost).toBeNull();
    expect(quote.attemptCost).toBeNull();
    expect(quote.tiers.every((tier) => tier.expectedCostPerRun === null)).toBe(true);
  });

  it('leaves every tier unpriced when the copy job cannot run (no T1 original)', () => {
    const quote = inventionQuote(inputs({ copyJobFee: null }));
    expect(quote.attemptCost).toBeNull();
    expect(quote.tiers.every((tier) => tier.expectedCostPerCopy === null)).toBe(true);
  });

  it('floors an invented copy at ME 0, TE 0 and one run', () => {
    const quote = inventionQuote(
      inputs({
        baseRuns: 1,
        decryptors: [
          {
            typeID: 1,
            name: 'Harsh',
            probabilityMultiplier: 1,
            me: -5,
            te: -9,
            runs: -3,
            unitPrice: 1,
          },
        ],
      })
    );
    expect(quote.tiers[1]).toMatchObject({ me: 0, te: 0, runs: 1 });
  });
});

describe('inventionOffers', () => {
  it('turns each priced tier into an invented copy offer priced per successful copy', () => {
    const offers = inventionOffers(
      inventionQuote(
        inputs({ decryptors: [{ ...ATTAINMENT, unitPrice: null }, OPTIMIZED_ATTAINMENT] })
      )
    );
    expect(offers).toHaveLength(2);
    expect(offers[0]).toMatchObject({ me: 2, te: 4, runs: 10, quantity: 1, invented: true });
    expect(offers[0]!.price).toBeCloseTo(10_785_531.6, 1);
    expect(offers[1]).toMatchObject({ me: 3, te: 2, runs: 12, quantity: 1, invented: true });
  });

  it('offers nothing when the attempt cannot be priced', () => {
    expect(inventionOffers(inventionQuote(inputs({ copyJobFee: null })))).toEqual([]);
  });
});

describe('researchJobFee', () => {
  it('charges the job fee on 2% of one run’s estimated item value', () => {
    const fee = researchJobFee(
      {
        materials: [
          { typeID: 34, quantity: 10 },
          { typeID: 35, quantity: 5 },
        ],
      },
      { 34: 1_000, 35: 2_000 },
      0.05,
      FACILITY_PRESETS.npcStation
    );
    expect(fee).toBeCloseTo(37, 6);
  });
});

const BLUEPRINT = {
  materials: [
    { typeID: 34, quantity: 10 },
    { typeID: 35, quantity: 5 },
  ],
};
const ADJUSTED = { 34: 1_000, 35: 2_000 };

describe('researchJobFee runs and lab rigs', () => {
  it('scales the base with the runs it covers', () => {
    const one = researchJobFee(BLUEPRINT, ADJUSTED, 0.05, FACILITY_PRESETS.npcStation);
    const five = researchJobFee(BLUEPRINT, ADJUSTED, 0.05, FACILITY_PRESETS.npcStation, undefined, {
      runs: 5,
    });
    expect(five).toBeCloseTo(one * 5, 6);
  });

  it('cuts only the cost index part by the lab rig', () => {
    const fee = researchJobFee(BLUEPRINT, ADJUSTED, 0.05, FACILITY_PRESETS.raitaru, 0, {
      rigCostBonusPct: 10,
    });
    const base = 400;
    expect(fee).toBeCloseTo(base * 0.05 * 0.97 * 0.9 + base * 0.04, 6);
  });
});

describe('lab rigs', () => {
  it('lists every lab rig kind after none', () => {
    expect(LAB_RIG_KIND_OPTIONS[0]).toBe('none');
    expect(LAB_RIG_KIND_OPTIONS).toContain('inventionCostT2');
    expect(LAB_RIG_KIND_OPTIONS).toContain('labT1');
  });

  it('gives the invention accelerator time but no cost bonus, scaled by security', () => {
    expect(
      labRigBonusPct(['inventionTimeT1', 'none', 'none'], 'invention', 'time', 'highsec')
    ).toBe(20);
    expect(
      labRigBonusPct(['inventionTimeT2', 'none', 'none'], 'invention', 'time', 'nullsec')
    ).toBeCloseTo(24 * 2.1, 6);
    expect(
      labRigBonusPct(['inventionTimeT1', 'none', 'none'], 'invention', 'cost', 'highsec')
    ).toBe(0);
  });

  it('keeps a copy rig off invention jobs and an invention rig off copy jobs', () => {
    expect(labRigBonusPct(['copyCostT1', 'none', 'none'], 'invention', 'cost', 'highsec')).toBe(0);
    expect(labRigBonusPct(['inventionCostT1', 'none', 'none'], 'copying', 'cost', 'highsec')).toBe(
      0
    );
    expect(labRigBonusPct(['copyCostT2', 'none', 'none'], 'copying', 'cost', 'lowsec')).toBeCloseTo(
      12 * 1.9,
      6
    );
  });

  it('gives L-Set and XL-Set rigs both time and cost', () => {
    expect(labRigBonusPct(['inventionT1', 'none', 'none'], 'invention', 'cost', 'highsec')).toBe(
      10
    );
    expect(labRigBonusPct(['labT2', 'none', 'none'], 'copying', 'time', 'highsec')).toBe(24);
    expect(labRigBonusPct(['labT2', 'none', 'none'], 'invention', 'cost', 'highsec')).toBe(12);
  });

  it('ignores manufacturing rigs and stacks lab rigs with the usual penalty', () => {
    expect(labRigBonusPct(['meT2', 'teT2', 'none'], 'invention', 'time', 'highsec')).toBe(0);
    expect(
      labRigBonusPct(['inventionTimeT1', 'labT1', 'none'], 'invention', 'time', 'highsec')
    ).toBeCloseTo(20 + 20 * 0.869, 6);
  });
});

function ctx(overrides: Partial<FacilityContext> = {}): FacilityContext {
  return {
    facility: FACILITY_PRESETS.npcStation,
    rigFit: EMPTY_RIG_FIT,
    security: 'highsec',
    ...overrides,
  };
}

describe('scienceTimeMultiplier', () => {
  const skills = {
    [SKILL_IDS.science]: 5,
    [SKILL_IDS.advancedIndustry]: 4,
    [SKILL_IDS.industry]: 5,
  };

  it('speeds copying by Science and Advanced Industry, never Industry', () => {
    expect(scienceTimeMultiplier('copying', skills, ctx())).toBeCloseTo(0.75 * 0.88, 9);
  });

  it('speeds invention by Advanced Industry only', () => {
    expect(scienceTimeMultiplier('invention', skills, ctx())).toBeCloseTo(0.88, 9);
  });

  it('applies the structure and its lab rigs', () => {
    const raitaru = ctx({
      facility: FACILITY_PRESETS.raitaru,
      rigFit: ['inventionTimeT1', 'none', 'none'],
    });
    expect(scienceTimeMultiplier('invention', {}, raitaru)).toBeCloseTo(0.85 * 0.8, 9);
  });

  it('ignores rigs in a station', () => {
    const station = ctx({ rigFit: ['labT2', 'none', 'none'] });
    expect(scienceTimeMultiplier('invention', {}, station)).toBe(1);
  });
});

describe('chanceOfAtLeast', () => {
  it('is certain for zero copies', () => {
    expect(chanceOfAtLeast(0, [])).toBe(1);
  });

  it('is one minus every attempt failing for one copy', () => {
    expect(
      chanceOfAtLeast(1, [
        { chance: 0.3, attempts: 3 },
        { chance: 0.5, attempts: 2 },
      ])
    ).toBeCloseTo(1 - 0.7 ** 3 * 0.5 ** 2, 9);
  });

  it('sums the binomial tail for several copies', () => {
    const p = 0.4;
    const exactlyZero = 0.6 ** 3;
    const exactlyOne = 3 * p * 0.6 ** 2;
    expect(chanceOfAtLeast(2, [{ chance: p, attempts: 3 }])).toBeCloseTo(
      1 - exactlyZero - exactlyOne,
      9
    );
  });

  it('is impossible with fewer attempts than copies', () => {
    expect(chanceOfAtLeast(3, [{ chance: 1, attempts: 2 }])).toBe(0);
  });
});

describe('expectedCopies', () => {
  it('adds each inventor’s attempts times chance', () => {
    expect(
      expectedCopies([
        { chance: 0.3, attempts: 3 },
        { chance: 0.5, attempts: 2 },
      ])
    ).toBeCloseTo(1.9, 9);
  });
});

describe('defaultInventionAttempts', () => {
  it('takes the fewest attempts reaching 85%, best chance first within free slots', () => {
    const split = defaultInventionAttempts(1, [
      { chance: 0.3, freeSlots: 5 },
      { chance: 0.4, freeSlots: 2 },
    ]);
    expect(split).toEqual([3, 2]);
    expect(
      chanceOfAtLeast(1, [
        { chance: 0.3, attempts: 3 },
        { chance: 0.4, attempts: 2 },
      ])
    ).toBeGreaterThanOrEqual(0.85);
    expect(
      chanceOfAtLeast(1, [
        { chance: 0.3, attempts: 2 },
        { chance: 0.4, attempts: 2 },
      ])
    ).toBeLessThan(0.85);
  });

  it('queues past the free slots on the best chance once every slot is used', () => {
    expect(defaultInventionAttempts(1, [{ chance: 0.3, freeSlots: 1 }])).toEqual([6]);
  });

  it('gives no attempts for no copies', () => {
    expect(defaultInventionAttempts(0, [{ chance: 0.3, freeSlots: 1 }])).toEqual([0]);
  });

  it('reaches 85% for a large order without stopping short', () => {
    const split = defaultInventionAttempts(250, [
      { chance: 0.45, freeSlots: 10 },
      { chance: 0.4, freeSlots: 10 },
    ]);
    expect(split).not.toBeNull();
    const [first, second] = split!;
    expect(
      chanceOfAtLeast(250, [
        { chance: 0.45, attempts: first! },
        { chance: 0.4, attempts: second! },
      ])
    ).toBeGreaterThanOrEqual(0.85);
    expect(first! + second!).toBeLessThan(620);
  });

  it('returns the split reached when the order is beyond any sensible queue', () => {
    const split = defaultInventionAttempts(1_000_000, [{ chance: 0.01, freeSlots: 1 }]);
    expect(split).not.toBeNull();
    expect(split![0]).toBeGreaterThan(0);
  });

  it('has no answer when nobody can succeed', () => {
    expect(defaultInventionAttempts(1, [{ chance: 0, freeSlots: 3 }])).toBeNull();
    expect(defaultInventionAttempts(1, [])).toBeNull();
  });
});

describe('rankInventionTiers', () => {
  const tiers = [
    { id: 'none', expectedCostPerRun: 1_000, me: 2 },
    { id: 'a', expectedCostPerRun: 800, me: 1 },
    { id: 'b', expectedCostPerRun: 900, me: 4 },
    { id: 'c', expectedCostPerRun: null, me: 3 },
  ];

  it('ranks building on cost per run plus the ME material delta, cheapest first', () => {
    const delta: Record<number, number> = { 1: 300, 2: 0, 4: -200 };
    const ranked = rankInventionTiers(tiers, 'build', (t) => delta[t.me] ?? null);
    expect(ranked.map((r) => [r.tier.id, r.score])).toEqual([
      ['b', 700],
      ['none', 1_000],
      ['a', 1_100],
      ['c', null],
    ]);
  });

  it('ranks selling on ask per run less cost per run, best margin first', () => {
    const ask: Record<number, number> = { 1: 1_000, 2: 1_500, 4: 1_200 };
    const ranked = rankInventionTiers(tiers, 'sell', (t) => ask[t.me] ?? null);
    expect(ranked.map((r) => [r.tier.id, r.score])).toEqual([
      ['none', 500],
      ['b', 300],
      ['a', 200],
      ['c', null],
    ]);
  });
});

describe('meMaterialDeltaPerRun', () => {
  const blueprint = {
    name: 'T2',
    time: 1,
    materials: [{ typeID: 34, quantity: 100 }],
    products: [{ typeID: 1, quantity: 1 }],
  };

  it('is zero at the base ME', () => {
    expect(meMaterialDeltaPerRun(blueprint, 10, 2, { 34: 5 }, ctx())).toBe(0);
  });

  it('prices the materials one more ME point saves, per run', () => {
    expect(meMaterialDeltaPerRun(blueprint, 10, 3, { 34: 5 }, ctx())).toBeCloseTo(-5, 9);
    expect(meMaterialDeltaPerRun(blueprint, 10, 0, { 34: 5 }, ctx())).toBeCloseTo(10, 9);
  });
});

describe('splitInventionAttempts', () => {
  it('fills free slots best chance first, then queues on the best chance', () => {
    const inventors = [
      { chance: 0.3, freeSlots: 5 },
      { chance: 0.4, freeSlots: 2 },
    ];
    expect(splitInventionAttempts(4, inventors)).toEqual([2, 2]);
    expect(splitInventionAttempts(9, inventors)).toEqual([5, 4]);
  });

  it('gives nothing to an inventor who cannot invent', () => {
    expect(
      splitInventionAttempts(3, [
        { chance: 0, freeSlots: 5 },
        { chance: 0.3, freeSlots: 1 },
      ])
    ).toEqual([0, 3]);
  });

  it('splits zero attempts as zeros', () => {
    expect(splitInventionAttempts(0, [{ chance: 0.3, freeSlots: 1 }])).toEqual([0]);
  });
});
