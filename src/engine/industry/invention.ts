import { sum } from '../math';
import type { BpcOffer } from './blueprintAcquisition';
import { estimatedItemValue, jobFee } from './jobCost';
import { effectiveMaterials } from './materials';
import { labRigBonusPct, SKILL_IDS } from './types';
import type {
  AdjustedPrices,
  FacilityContext,
  FacilityPreset,
  HubPrices,
  IndustryBlueprint,
  InventionRankBasis,
  ScienceJob,
  SkillLevels,
} from './types';

export const INVENTED_BASE_ME = 2;
export const INVENTED_BASE_TE = 4;
const RESEARCH_JOB_EIV_SHARE = 0.02;

export interface InventionSkillLevels {
  science: readonly number[];
  encryption: number;
}

export function inventionChance(
  baseProbability: number,
  skills: InventionSkillLevels,
  probabilityMultiplier = 1
): number {
  const science = sum(skills.science);
  const chance =
    baseProbability * (1 + science / 30 + skills.encryption / 40) * probabilityMultiplier;
  return Math.min(1, chance);
}

export interface InventionDatacoreInput {
  typeID: number;
  quantity: number;
  unitPrice: number | null;
}

export interface InventionDecryptorInput {
  typeID: number;
  name: string;
  probabilityMultiplier: number;
  me: number;
  te: number;
  runs: number;
  unitPrice: number | null;
}

export interface InventionQuoteInputs {
  baseProbability: number;
  baseRuns: number;
  skills: InventionSkillLevels;
  datacores: readonly InventionDatacoreInput[];
  copyJobFee: number | null;
  inventionJobFee: number;
  decryptors: readonly InventionDecryptorInput[];
}

export interface InventionDatacoreLine extends InventionDatacoreInput {
  lineCost: number | null;
}

export interface InventionTier {
  decryptor: { typeID: number; name: string; unitPrice: number | null } | null;
  chance: number;
  me: number;
  te: number;
  runs: number;
  attemptCost: number | null;
  expectedCostPerCopy: number | null;
  expectedCostPerRun: number | null;
}

export interface InventionQuote {
  datacores: InventionDatacoreLine[];
  datacoreCost: number | null;
  copyJobFee: number | null;
  inventionJobFee: number;
  chance: number;
  attemptCost: number | null;
  tiers: InventionTier[];
}

function sumOrNull(values: readonly (number | null)[]): number | null {
  let total = 0;
  for (const value of values) {
    if (value === null) return null;
    total += value;
  }
  return total;
}

function tierFor(
  inputs: InventionQuoteInputs,
  baseAttempt: number | null,
  decryptor: InventionDecryptorInput | null
): InventionTier {
  const chance = inventionChance(
    inputs.baseProbability,
    inputs.skills,
    decryptor?.probabilityMultiplier ?? 1
  );
  const runs = Math.max(1, inputs.baseRuns + (decryptor?.runs ?? 0));
  const attemptCost =
    baseAttempt === null ? null : sumOrNull([baseAttempt, decryptor ? decryptor.unitPrice : 0]);
  const expectedCostPerCopy = attemptCost === null || chance <= 0 ? null : attemptCost / chance;
  return {
    decryptor: decryptor
      ? { typeID: decryptor.typeID, name: decryptor.name, unitPrice: decryptor.unitPrice }
      : null,
    chance,
    me: Math.max(0, INVENTED_BASE_ME + (decryptor?.me ?? 0)),
    te: Math.max(0, INVENTED_BASE_TE + (decryptor?.te ?? 0)),
    runs,
    attemptCost,
    expectedCostPerCopy,
    expectedCostPerRun: expectedCostPerCopy === null ? null : expectedCostPerCopy / runs,
  };
}

export function inventionQuote(inputs: InventionQuoteInputs): InventionQuote {
  const datacores = inputs.datacores.map((d): InventionDatacoreLine => ({
    ...d,
    lineCost: d.unitPrice === null ? null : d.quantity * d.unitPrice,
  }));
  const datacoreCost = sumOrNull(datacores.map((d) => d.lineCost));
  const attemptCost = sumOrNull([datacoreCost, inputs.copyJobFee, inputs.inventionJobFee]);
  return {
    datacores,
    datacoreCost,
    copyJobFee: inputs.copyJobFee,
    inventionJobFee: inputs.inventionJobFee,
    chance: inventionChance(inputs.baseProbability, inputs.skills),
    attemptCost,
    tiers: [null, ...inputs.decryptors].map((d) => tierFor(inputs, attemptCost, d)),
  };
}

export function inventionOffers(quote: InventionQuote): BpcOffer[] {
  return quote.tiers.flatMap((tier) =>
    tier.expectedCostPerCopy === null
      ? []
      : [
          {
            me: tier.me,
            te: tier.te,
            runs: tier.runs,
            quantity: 1,
            price: tier.expectedCostPerCopy,
            invented: true as const,
          },
        ]
  );
}

export interface ResearchJobFeeOptions {
  runs?: number;
  rigCostBonusPct?: number;
  regionalTaxPct?: number;
}

export function researchJobFee(
  builtBy: Pick<IndustryBlueprint, 'materials'>,
  adjustedPrices: AdjustedPrices,
  systemCostIndex: number,
  facility: FacilityPreset,
  facilityTaxPct?: number,
  options: ResearchJobFeeOptions = {}
): number {
  const eiv = estimatedItemValue(builtBy, options.runs ?? 1, adjustedPrices);
  return jobFee(
    eiv * RESEARCH_JOB_EIV_SHARE,
    systemCostIndex,
    facility,
    facilityTaxPct,
    options.regionalTaxPct,
    options.rigCostBonusPct
  ).total;
}

const SCIENCE_COPY_PCT_PER_LEVEL = 5;
const ADVANCED_INDUSTRY_SCIENCE_PCT_PER_LEVEL = 3;

export function scienceTimeMultiplier(
  job: ScienceJob,
  skills: Readonly<SkillLevels>,
  ctx: FacilityContext
): number {
  const level = (typeID: number) => skills[typeID] ?? 0;
  const science =
    job === 'copying' ? 1 - (SCIENCE_COPY_PCT_PER_LEVEL * level(SKILL_IDS.science)) / 100 : 1;
  const advancedIndustry =
    1 - (ADVANCED_INDUSTRY_SCIENCE_PCT_PER_LEVEL * level(SKILL_IDS.advancedIndustry)) / 100;
  const rigPct = ctx.facility.structure ? labRigBonusPct(ctx.rigFit, job, 'time', ctx.security) : 0;
  return science * advancedIndustry * (1 - ctx.facility.timeBonusPct / 100) * (1 - rigPct / 100);
}

export interface InventorAttempts {
  chance: number;
  attempts: number;
}

function withAttempt(exactly: readonly number[], chance: number): number[] {
  const next = new Array<number>(exactly.length + 1).fill(0);
  exactly.forEach((p, k) => {
    next[k]! += p * (1 - chance);
    next[k + 1]! += p * chance;
  });
  return next;
}

function tailFrom(exactly: readonly number[], copies: number): number {
  return Math.min(1, sum(exactly.slice(copies)));
}

export function chanceOfAtLeast(copies: number, inventors: readonly InventorAttempts[]): number {
  if (copies <= 0) return 1;
  let exactly = [1];
  for (const { chance, attempts } of inventors) {
    for (let i = 0; i < attempts; i += 1) exactly = withAttempt(exactly, chance);
  }
  return tailFrom(exactly, copies);
}

export function expectedCopies(inventors: readonly InventorAttempts[]): number {
  return sum(inventors.map((i) => i.chance * i.attempts));
}

export const DEFAULT_INVENTION_CONFIDENCE = 0.85;
const MAX_DEFAULT_ATTEMPTS = 5_000;

export interface InventorCapacity {
  chance: number;
  freeSlots: number;
}

function bestInventor(
  inventors: readonly InventorCapacity[],
  attempts: readonly number[],
  withinSlots: boolean
): number {
  let best = -1;
  inventors.forEach((inventor, i) => {
    if (inventor.chance <= 0) return;
    if (withinSlots && attempts[i]! >= inventor.freeSlots) return;
    if (best === -1 || inventor.chance > inventors[best]!.chance) best = i;
  });
  return best;
}

function addAttempt(inventors: readonly InventorCapacity[], attempts: number[]): number {
  const withinSlots = bestInventor(inventors, attempts, true);
  const next = withinSlots === -1 ? bestInventor(inventors, attempts, false) : withinSlots;
  if (next !== -1) attempts[next]! += 1;
  return next;
}

export function splitInventionAttempts(
  total: number,
  inventors: readonly InventorCapacity[]
): number[] {
  const attempts = inventors.map(() => 0);
  for (let i = 0; i < total; i += 1) if (addAttempt(inventors, attempts) === -1) break;
  return attempts;
}

export function defaultInventionAttempts(
  copiesWanted: number,
  inventors: readonly InventorCapacity[],
  confidence = DEFAULT_INVENTION_CONFIDENCE
): number[] | null {
  const attempts = inventors.map(() => 0);
  if (copiesWanted <= 0) return attempts;
  let exactly = [1];
  for (let total = 0; total < MAX_DEFAULT_ATTEMPTS; total += 1) {
    const added = addAttempt(inventors, attempts);
    if (added === -1) return null;
    exactly = withAttempt(exactly, inventors[added]!.chance);
    if (tailFrom(exactly, copiesWanted) >= confidence) return attempts;
  }
  return attempts;
}

export interface RankedInventionTier<T> {
  tier: T;
  score: number | null;
}

export function rankInventionTiers<T extends { expectedCostPerRun: number | null }>(
  tiers: readonly T[],
  basis: InventionRankBasis,
  valuePerRun: (tier: T) => number | null
): RankedInventionTier<T>[] {
  const scored = tiers.map((tier): RankedInventionTier<T> => {
    const cost = tier.expectedCostPerRun;
    const value = valuePerRun(tier);
    if (cost === null || value === null) return { tier, score: null };
    return { tier, score: basis === 'build' ? cost + value : value - cost };
  });
  const direction = basis === 'build' ? 1 : -1;
  return scored.sort((a, b) => {
    if (a.score === null || b.score === null)
      return a.score === null ? (b.score === null ? 0 : 1) : -1;
    return (a.score - b.score) * direction;
  });
}

export function meMaterialDeltaPerRun(
  blueprint: IndustryBlueprint,
  runs: number,
  me: number,
  prices: HubPrices,
  ctx: FacilityContext,
  baseMe = INVENTED_BASE_ME
): number {
  const cost = (atMe: number) =>
    sum(
      effectiveMaterials(blueprint, runs, atMe, ctx).map(
        (m) => m.quantity * (prices[m.typeID] ?? 0)
      )
    );
  return (cost(me) - cost(baseMe)) / runs;
}
