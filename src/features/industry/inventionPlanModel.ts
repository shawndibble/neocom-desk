import {
  chanceOfAtLeast,
  defaultInventionAttempts,
  expectedCopies,
  inventionChance,
  inventionQuote,
  meMaterialDeltaPerRun,
  rankInventionTiers,
  researchJobFee,
  scienceTimeMultiplier,
  type InventionTier,
} from '@/engine/industry/invention';
import { maxJobSlots, runningJobCountsByCategory } from '@/engine/industry/jobSlots';
import { materialCostLines } from '@/engine/industry/sourcing';
import type {
  FacilityContext,
  HubPrices,
  InventionRankBasis,
  MaterialCostLine,
  SkillLevels,
} from '@/engine/industry/types';
import { sum } from '@/engine/math';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { InventionPlanRecord } from './inventionPlan';
import {
  inventionSkillLevels,
  scienceRigCostBonusPct,
  type InventionMarket,
  type InventionRecipeInfo,
} from './inventionSources';
import type { MarketSnapshot } from './marketData';
import type { PlanJobSlotData } from './planJobSlots';
import { facilityContextFor } from './planFacilityContext';

export interface InventionInventorInput {
  characterId: number;
  name: string;
  skills: SkillLevels;
  freeScienceSlots: number;
  maxScienceSlots: number;
}

export interface InventionComparableAsk {
  me: number;
  runs: number;
  price: number;
}

export interface InventionPlanModelInput {
  plan: InventionPlanRecord;
  catalog: Pick<BlueprintCatalog, 'byBlueprintTypeID'>;
  market: InventionMarket;
  snapshot: Pick<
    MarketSnapshot,
    | 'adjustedPrices'
    | 'copyingCostIndex'
    | 'inventionCostIndex'
    | 'regionalTaxPct'
    | 'hubPrices'
    | 'hubBuyPrices'
  > | null;
  inventors: readonly InventionInventorInput[];
  ownedBlueprints: readonly Pick<CharacterBlueprint, 'type_id' | 'runs'>[];
  comparableAsks?: readonly InventionComparableAsk[];
  buildContext?: FacilityContext;
}

export interface InventionDecryptorRow {
  decryptorTypeID: number | null;
  name: string | null;
  chance: number;
  runs: number;
  me: number;
  te: number;
  unitPrice: number | null;
  attemptCost: number | null;
  costPerCopy: number | null;
  costPerRun: number | null;
  score: number | null;
  auto: boolean;
  using: boolean;
}

export interface InventionInventorRow {
  characterId: number;
  name: string;
  chance: number;
  freeSlots: number;
  maxSlots: number;
  attempts: number;
  seconds: number;
}

export interface InventionInputLine extends MaterialCostLine {
  kind: 'datacore' | 'decryptor';
  marketPrice: number | null;
}

export interface InventionJobLine {
  kind: 'copy' | 'invention';
  count: number;
  feeEach: number | null;
  fee: number | null;
  seconds: number;
}

export interface InventionPlanModel {
  recipe: InventionRecipeInfo;
  t1BlueprintTypeID: number;
  productTypeID: number | null;
  copiesWanted: number;
  rankFor: InventionRankBasis;
  copyFirst: boolean;
  ownsT1Original: boolean;
  attemptsOverridden: boolean;
  using: InventionDecryptorRow;
  autoDecryptorTypeID: number | null;
  decryptorPicked: boolean;
  decryptors: InventionDecryptorRow[];
  inventors: InventionInventorRow[];
  attempts: number;
  chanceOfWanted: number;
  expectedCopies: number;
  chanceRange: readonly [number, number] | null;
  inputs: InventionInputLine[];
  jobs: InventionJobLine[];
  costs: {
    perAttempt: number | null;
    total: number | null;
    toSpend: number | null;
    expectedPerCopy: number | null;
    expectedPerRun: number | null;
  };
  seconds: { copy: number; invention: number; total: number };
  sale: {
    pricePerCopy: number | null;
    marginPerCopy: number | null;
    lowestAsk: number | null;
    askCount: number;
  };
}

export interface InventionInventorsInput {
  recipe: InventionRecipeInfo;
  characters: readonly { characterId: number; name: string }[];
  skillsByCharacter: ReadonlyMap<number, SkillLevels>;
  slots: PlanJobSlotData | null;
  ownerId: number;
}

function freeScienceSlots(slots: PlanJobSlotData | null, characterId: number) {
  const character = slots?.characters.find((c) => c.characterId === characterId);
  if (!slots || !character) return { free: 1, max: 1 };
  const max = maxJobSlots(character.skills).science;
  const running = runningJobCountsByCategory(character.jobs, slots.loadedAtMs).science;
  return { free: Math.max(0, max - running), max };
}

export function inventionInventors({
  recipe,
  characters,
  skillsByCharacter,
  slots,
  ownerId,
}: InventionInventorsInput): InventionInventorInput[] {
  return characters.flatMap((character) => {
    const skills = skillsByCharacter.get(character.characterId);
    if (!skills) return [];
    const levels = inventionSkillLevels(recipe, skills);
    const trained =
      levels.science.every((level) => level > 0) &&
      (recipe.encryptionSkill === null || levels.encryption > 0);
    if (!trained && character.characterId !== ownerId) return [];
    const { free, max } = freeScienceSlots(slots, character.characterId);
    return [
      {
        characterId: character.characterId,
        name: character.name,
        skills,
        freeScienceSlots: free,
        maxScienceSlots: max,
      },
    ];
  });
}

function chanceFor(
  recipe: InventionRecipeInfo,
  inventor: InventionInventorInput,
  multiplier: number
): number {
  return inventionChance(
    recipe.baseProbability,
    inventionSkillLevels(recipe, inventor.skills),
    multiplier
  );
}

function meanChance(chances: readonly number[], weights: readonly number[]): number {
  const total = sum(weights);
  if (chances.length === 0) return 0;
  if (total <= 0) return sum(chances) / chances.length;
  return sum(chances.map((c, i) => c * weights[i]!)) / total;
}

const COMPARABLE_RUNS_BAND = 0.5;

export function isComparableAsk(
  ask: Pick<InventionComparableAsk, 'me' | 'runs'>,
  tier: { me: number; runs: number }
): boolean {
  return (
    ask.runs > 0 &&
    ask.me === tier.me &&
    Math.abs(ask.runs - tier.runs) <= tier.runs * COMPARABLE_RUNS_BAND
  );
}

function comparableAsksFor(
  asks: readonly InventionComparableAsk[],
  tier: { me: number; runs: number }
): InventionComparableAsk[] {
  return asks.filter((ask) => isComparableAsk(ask, tier));
}

function lowestAskPerRun(
  asks: readonly InventionComparableAsk[],
  tier: { me: number; runs: number }
): number | null {
  const perRun = comparableAsksFor(asks, tier).map((a) => a.price / a.runs);
  return perRun.length === 0 ? null : Math.min(...perRun);
}

function attemptsFor(
  plan: InventionPlanRecord,
  inventors: readonly InventionInventorInput[],
  chances: readonly number[]
): number[] {
  const overrides = plan.invention.attempts;
  if (overrides !== undefined) return inventors.map((i) => overrides[i.characterId] ?? 0);
  return (
    defaultInventionAttempts(
      plan.invention.copiesWanted,
      inventors.map((inventor, i) => ({
        chance: chances[i]!,
        freeSlots: inventor.freeScienceSlots,
      }))
    ) ?? inventors.map(() => 0)
  );
}

export function inventionCostIndexMissing(
  snapshot: Pick<MarketSnapshot, 'copyingCostIndex' | 'inventionCostIndex'> | null,
  copyFirst: boolean
): boolean {
  if (snapshot === null) return false;
  return snapshot.inventionCostIndex == null || (copyFirst && snapshot.copyingCostIndex == null);
}

export function inventionPlanModel(input: InventionPlanModelInput): InventionPlanModel | null {
  const { plan, catalog, market, snapshot, inventors } = input;
  const recipe = market.recipeFor(plan.blueprintTypeID);
  const t1 = recipe ? catalog.byBlueprintTypeID.get(recipe.t1BlueprintTypeID) : undefined;
  const t2 = catalog.byBlueprintTypeID.get(plan.blueprintTypeID);
  const adjustedPrices = snapshot?.adjustedPrices;
  if (!recipe || !t1 || !t2 || !snapshot || !adjustedPrices) return null;

  const settings = plan.invention;
  const rankFor = settings.rankFor ?? 'build';
  const facilityCtx = facilityContextFor(plan);
  const ownsT1Original = input.ownedBlueprints.some(
    (b) => b.type_id === recipe.t1BlueprintTypeID && b.runs === -1
  );
  const marketPrices =
    plan.materialPriceBasis === 'buy' ? snapshot.hubBuyPrices : snapshot.hubPrices;
  const marketPriceFor = (typeID: number) =>
    marketPrices[typeID] ?? market.unitPriceFor(typeID) ?? null;
  const priceFor = (typeID: number) =>
    plan.materialSourcing?.[typeID]?.overridePrice ?? marketPriceFor(typeID);

  const fee = (job: 'copying' | 'invention', index: number | null | undefined) =>
    index == null
      ? null
      : researchJobFee(
          (job === 'copying' ? t1 : t2).blueprint,
          adjustedPrices,
          index,
          facilityCtx.facility,
          facilityCtx.facilityTaxPct,
          {
            rigCostBonusPct: scienceRigCostBonusPct(job, facilityCtx),
            regionalTaxPct: snapshot.regionalTaxPct,
          }
        );
  const indexOverride =
    plan.costIndexOverridePct === undefined ? undefined : plan.costIndexOverridePct / 100;
  const copyFeeEach = settings.copyFirst
    ? fee('copying', indexOverride ?? snapshot.copyingCostIndex)
    : 0;
  const inventionFeeEach = fee('invention', indexOverride ?? snapshot.inventionCostIndex);

  const quote = inventionQuote({
    baseProbability: recipe.baseProbability,
    baseRuns: recipe.baseRuns,
    skills: { science: [], encryption: 0 },
    datacores: recipe.datacores.map((d) => ({ ...d, unitPrice: priceFor(d.typeID) })),
    copyJobFee: copyFeeEach,
    inventionJobFee: inventionFeeEach ?? 0,
    decryptors: market.decryptors.map((d) => ({ ...d, unitPrice: priceFor(d.typeID) })),
  });
  const tiers = inventionFeeEach === null ? [] : quote.tiers;
  const multiplierOf = (tier: InventionTier) =>
    market.decryptors.find((d) => d.typeID === tier.decryptor?.typeID)?.probabilityMultiplier ?? 1;
  const chancesAt = (tier: InventionTier) =>
    inventors.map((inventor) => chanceFor(recipe, inventor, multiplierOf(tier)));

  const asks = input.comparableAsks ?? [];
  const productPrices: HubPrices = snapshot.hubPrices;
  const buildCtx = input.buildContext ?? facilityCtx;
  const valuePerRun = (tier: InventionTier) =>
    rankFor === 'build'
      ? meMaterialDeltaPerRun(t2.blueprint, tier.runs, tier.me, productPrices, buildCtx)
      : lowestAskPerRun(asks, tier);

  const rowsWith = (weights: readonly number[]) =>
    tiers.map((tier) => {
      const chance = meanChance(chancesAt(tier), weights);
      const costPerCopy =
        tier.attemptCost === null || chance <= 0 ? null : tier.attemptCost / chance;
      return {
        tier,
        chance,
        costPerCopy,
        expectedCostPerRun: costPerCopy === null ? null : costPerCopy / tier.runs,
      };
    });

  const noDecryptor = tiers[0];
  const firstWeights = noDecryptor
    ? attemptsFor(plan, inventors, chancesAt(noDecryptor))
    : inventors.map(() => 0);
  const firstRanking = rankInventionTiers(rowsWith(firstWeights), rankFor, (r) =>
    valuePerRun(r.tier)
  );
  const autoTier = (firstRanking.find((r) => r.score !== null) ?? firstRanking[0])?.tier.tier;
  const pickedTier =
    settings.decryptorTypeID === undefined
      ? undefined
      : tiers.find((t) => (t.decryptor?.typeID ?? null) === settings.decryptorTypeID);
  const usingTier = pickedTier ?? autoTier;
  if (!usingTier) return null;

  const usingChances = chancesAt(usingTier);
  const attempts = attemptsFor(plan, inventors, usingChances);
  const totalAttempts = sum(attempts);
  const ranking = rankInventionTiers(rowsWith(attempts), rankFor, (r) => valuePerRun(r.tier));
  const decryptors = ranking.map(({ tier: row, score }): InventionDecryptorRow => {
    const typeID = row.tier.decryptor?.typeID ?? null;
    return {
      decryptorTypeID: typeID,
      name: row.tier.decryptor?.name ?? null,
      chance: row.chance,
      runs: row.tier.runs,
      me: row.tier.me,
      te: row.tier.te,
      unitPrice: row.tier.decryptor?.unitPrice ?? null,
      attemptCost: row.tier.attemptCost,
      costPerCopy: row.costPerCopy,
      costPerRun: row.expectedCostPerRun,
      score,
      auto: row.tier === autoTier,
      using: row.tier === usingTier,
    };
  });
  const using = decryptors.find((d) => d.using)!;

  const split = inventors.map((_, i) => ({ chance: usingChances[i]!, attempts: attempts[i]! }));
  const expected = expectedCopies(split);
  const activeChances = usingChances.filter((_, i) => attempts[i]! > 0);

  const lead = inventors.find((i) => i.characterId === plan.characterId) ?? inventors[0];
  const copySecondsEach =
    recipe.copyTime * scienceTimeMultiplier('copying', lead?.skills ?? {}, facilityCtx);
  const inventorRows = inventors.map((inventor, i): InventionInventorRow => {
    const perAttempt =
      recipe.inventionTime * scienceTimeMultiplier('invention', inventor.skills, facilityCtx);
    const waves = Math.ceil(attempts[i]! / Math.max(1, inventor.freeScienceSlots));
    return {
      characterId: inventor.characterId,
      name: inventor.name,
      chance: usingChances[i]!,
      freeSlots: inventor.freeScienceSlots,
      maxSlots: inventor.maxScienceSlots,
      attempts: attempts[i]!,
      seconds: waves * perAttempt,
    };
  });
  const copySeconds = settings.copyFirst ? copySecondsEach * totalAttempts : 0;
  const inventionSeconds = Math.max(0, ...inventorRows.map((r) => r.seconds));

  const decryptorTypeID = usingTier.decryptor?.typeID;
  const needs = [
    ...recipe.datacores.map((d) => ({
      kind: 'datacore' as const,
      typeID: d.typeID,
      quantity: d.quantity * totalAttempts,
    })),
    ...(decryptorTypeID === undefined
      ? []
      : [{ kind: 'decryptor' as const, typeID: decryptorTypeID, quantity: totalAttempts }]),
  ];
  const marketMap: HubPrices = {};
  for (const need of needs) {
    const price = marketPriceFor(need.typeID);
    if (price !== null) marketMap[need.typeID] = price;
  }
  const lines = materialCostLines(
    needs.map((n) => ({ typeID: n.typeID, baseQuantity: n.quantity, quantity: n.quantity })),
    marketMap,
    plan.materialSourcing
  );
  const inputs = lines.map((line, i): InventionInputLine => ({
    ...line,
    kind: needs[i]!.kind,
    marketPrice: marketMap[line.typeID] ?? null,
  }));

  const times = (each: number | null, count: number) => (each === null ? null : each * count);
  const jobs: InventionJobLine[] = [
    ...(settings.copyFirst
      ? [
          {
            kind: 'copy' as const,
            count: totalAttempts,
            feeEach: copyFeeEach,
            fee: times(copyFeeEach, totalAttempts),
            seconds: copySeconds,
          },
        ]
      : []),
    {
      kind: 'invention',
      count: totalAttempts,
      feeEach: inventionFeeEach,
      fee: times(inventionFeeEach, totalAttempts),
      seconds: inventionSeconds,
    },
  ];

  const total = times(usingTier.attemptCost, totalAttempts);
  const unpriced = inputs.some((l) => l.unpriced) || jobs.some((j) => j.fee === null);
  const toSpend = unpriced
    ? null
    : sum(inputs.map((l) => l.lineCost)) + sum(jobs.map((j) => j.fee ?? 0));
  const expectedPerCopy = total === null || expected <= 0 ? null : total / expected;
  const pricePerCopy = plan.productSalePrice ?? null;
  const usingAsks = comparableAsksFor(asks, usingTier);
  const lowestPerRun = lowestAskPerRun(asks, usingTier);

  return {
    recipe,
    t1BlueprintTypeID: recipe.t1BlueprintTypeID,
    productTypeID: t2.blueprint.products[0]?.typeID ?? null,
    copiesWanted: settings.copiesWanted,
    rankFor,
    copyFirst: settings.copyFirst,
    ownsT1Original,
    attemptsOverridden: settings.attempts !== undefined,
    using,
    autoDecryptorTypeID: autoTier?.decryptor?.typeID ?? null,
    decryptorPicked: pickedTier !== undefined,
    decryptors,
    inventors: inventorRows,
    attempts: totalAttempts,
    chanceOfWanted: chanceOfAtLeast(settings.copiesWanted, split),
    expectedCopies: expected,
    chanceRange:
      activeChances.length === 0 ? null : [Math.min(...activeChances), Math.max(...activeChances)],
    inputs,
    jobs,
    costs: {
      perAttempt: usingTier.attemptCost,
      total,
      toSpend,
      expectedPerCopy,
      expectedPerRun: expectedPerCopy === null ? null : expectedPerCopy / usingTier.runs,
    },
    seconds: {
      copy: copySeconds,
      invention: inventionSeconds,
      total: copySeconds + inventionSeconds,
    },
    sale: {
      pricePerCopy,
      marginPerCopy:
        pricePerCopy === null || expectedPerCopy === null ? null : pricePerCopy - expectedPerCopy,
      lowestAsk: lowestPerRun === null ? null : lowestPerRun * usingTier.runs,
      askCount: usingAsks.length,
    },
  };
}
