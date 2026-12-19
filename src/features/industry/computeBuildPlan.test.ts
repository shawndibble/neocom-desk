import { describe, it, expect } from 'vitest';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { buildVsBuy } from '@/engine/industry/buildVsBuy';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { IndustryBlueprint } from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import { computeBuildPlan } from './computeBuildPlan';

const BLUEPRINT: IndustryBlueprint = {
  name: 'Rifter Blueprint',
  time: 1200,
  materials: [{ typeID: 34, quantity: 4500 }],
  products: [{ typeID: 587, quantity: 1 }],
};

const BASE_PLAN: Pick<
  BuildPlanRecord,
  | 'runs'
  | 'me'
  | 'te'
  | 'facility'
  | 'rigFit'
  | 'rigLevel'
  | 'security'
  | 'facilityTaxPct'
  | 'materialSourcing'
> = {
  runs: 10,
  me: 5,
  te: 10,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
};

const MARKET = {
  systemCostIndex: 0.05,
  adjustedPrices: { 34: 4.2 },
  hubPrices: { 34: 5.5, 587: 2_000_000 },
  modifiers: NO_CHARACTER_MODIFIERS,
};

describe('computeBuildPlan', () => {
  it('produces the same result as calling buildVsBuy directly with equivalent inputs', () => {
    const { result, error } = computeBuildPlan({
      plan: BASE_PLAN,
      blueprint: BLUEPRINT,
      ...MARKET,
    });

    const expected = buildVsBuy({
      blueprint: BLUEPRINT,
      runs: 10,
      me: 5,
      te: 10,
      facility: FACILITY_PRESETS.npcStation,
      rigFit: ['none', 'none', 'none'],
      security: 'highsec',
      facilityTaxPct: undefined,
      ...MARKET,
    });

    expect(error).toBeNull();
    expect(result).toEqual(expected);
  });

  it("passes the plan's material sourcing through to the engine", () => {
    const { result, error } = computeBuildPlan({
      plan: { ...BASE_PLAN, materialSourcing: { 34: { ownedQuantity: 20_000, overridePrice: 4 } } },
      blueprint: BLUEPRINT,
      ...MARKET,
    });
    expect(error).toBeNull();
    const tritanium = result?.materials[0];
    expect(tritanium?.ownedQuantity).toBe(20_000);
    expect(tritanium?.unitPrice).toBe(4);
    expect(result?.materialCost).toBeCloseTo((tritanium!.quantity - 20_000) * 4, 6);
  });

  it("ignores the plan's owned quantity, but keeps its override price, when ignoreOwnedStock is set", () => {
    const { result, error } = computeBuildPlan({
      plan: { ...BASE_PLAN, materialSourcing: { 34: { ownedQuantity: 20_000, overridePrice: 4 } } },
      blueprint: BLUEPRINT,
      ...MARKET,
      ignoreOwnedStock: true,
    });
    expect(error).toBeNull();
    const tritanium = result?.materials[0];
    expect(tritanium?.ownedQuantity).toBe(0);
    expect(tritanium?.remainingQuantity).toBe(tritanium?.quantity);
    expect(tritanium?.unitPrice).toBe(4);
  });

  it('clamps a cleared/invalid runs field to 1 instead of throwing', () => {
    const { result, error } = computeBuildPlan({
      plan: { ...BASE_PLAN, runs: 0 },
      blueprint: BLUEPRINT,
      ...MARKET,
    });
    expect(error).toBeNull();
    expect(result?.materials[0].baseQuantity).toBe(4500);
  });

  it('clamps ME/TE outside the engine ranges instead of throwing', () => {
    const { result, error } = computeBuildPlan({
      plan: { ...BASE_PLAN, me: 99, te: -5 },
      blueprint: BLUEPRINT,
      ...MARKET,
    });
    expect(error).toBeNull();
    expect(result).not.toBeNull();
  });

  it('drops facilityTaxPct for an NPC station even when the plan has one set (fixed 0.25% tax)', () => {
    const { result } = computeBuildPlan({
      plan: { ...BASE_PLAN, facilityTaxPct: 5 },
      blueprint: BLUEPRINT,
      ...MARKET,
    });
    const withoutTax = computeBuildPlan({
      plan: BASE_PLAN,
      blueprint: BLUEPRINT,
      ...MARKET,
    }).result;
    expect(result?.jobFee.facilityTax).toBe(withoutTax?.jobFee.facilityTax);
  });

  describe('Craft Scope', () => {
    const REACTION: IndustryBlueprint = {
      name: 'Tritanium Reaction Formula',
      time: 3600,
      materials: [{ typeID: 35, quantity: 100 }],
      products: [{ typeID: 34, quantity: 100 }],
      activity: 'reaction',
    };
    const recipeFor = (typeID: number) =>
      typeID === 34 ? ({ method: 'reaction', blueprint: REACTION } as const) : null;
    const scoped = {
      blueprint: BLUEPRINT,
      ...MARKET,
      hubPrices: { ...MARKET.hubPrices, 35: 3 },
      adjustedPrices: { ...MARKET.adjustedPrices, 35: 3 },
      recipeFor,
    };

    it('builds a reaction material the plan lists when reactions are included', () => {
      const { result } = computeBuildPlan({
        plan: { ...BASE_PLAN, buildHere: [34], includeReactions: true },
        ...scoped,
      });
      expect(result?.materials[0].subBuild).toBeDefined();
    });

    it('buys it instead while reactions are off, and builds it again when they return', () => {
      const off = computeBuildPlan({
        plan: { ...BASE_PLAN, buildHere: [34], includeReactions: false },
        ...scoped,
      }).result;
      expect(off?.materials[0].subBuild).toBeUndefined();
      expect(off?.materials[0].unitPrice).toBe(5.5);

      const on = computeBuildPlan({
        plan: { ...BASE_PLAN, buildHere: [34], includeReactions: true },
        ...scoped,
      }).result;
      expect(on?.materials[0].subBuild).toBeDefined();
    });

    it('keeps building reactions in a reaction plan whatever Include Reactions says', () => {
      const { result } = computeBuildPlan({
        plan: { ...BASE_PLAN, buildHere: [34] },
        ...scoped,
        blueprint: { ...REACTION, materials: [{ typeID: 34, quantity: 100 }] },
      });
      expect(result?.materials[0].subBuild).toBeDefined();
    });
  });

  it('keeps facilityTaxPct for a player structure', () => {
    const { result } = computeBuildPlan({
      plan: { ...BASE_PLAN, facility: 'raitaru', facilityTaxPct: 2 },
      blueprint: BLUEPRINT,
      ...MARKET,
    });
    expect(result?.jobFee.facilityTax).toBeGreaterThan(0);
  });

  it('forces ME/TE to 0 for a reaction blueprint regardless of the stored plan value (issue #460: reaction formulas are always unresearched)', () => {
    const reactionBlueprint: IndustryBlueprint = { ...BLUEPRINT, activity: 'reaction' };
    const { result } = computeBuildPlan({
      plan: { ...BASE_PLAN, facility: 'athanor', me: 10, te: 20 },
      blueprint: reactionBlueprint,
      ...MARKET,
    });
    const zeroed = computeBuildPlan({
      plan: { ...BASE_PLAN, facility: 'athanor', me: 0, te: 0 },
      blueprint: reactionBlueprint,
      ...MARKET,
    }).result;
    expect(result).toEqual(zeroed);
  });
});
