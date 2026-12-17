import { FUEL_BLOCK_TYPE_IDS } from '@/engine/corp/starbases';
import {
  SERVICE_FUEL_ATTRIBUTE_ID,
  SERVICE_MODULE_TYPE_IDS,
  SERVICE_ROLE_BONUS_ATTRIBUTE_ID,
  serviceFacts,
  type ServiceFact,
  type ServiceJob,
} from '@/engine/corp/structureServices';
import { accountCorpReaders } from '@/features/corp/corpReadAccess';
import { loadCorporationIndustryJobsWithCompleted } from '@/features/corp/jobs';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import { getHubPrices } from '@/market/prices';
import { loadTypeInfo } from '@/sde/loadTypeInfo';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { StructureSource } from './structureRows';

async function typeAttribute(typeId: number, attributeId: number): Promise<number | undefined> {
  const info = await loadTypeInfo(typeId).catch(() => null);
  return info?.attributes.find(([id]) => id === attributeId)?.[1];
}

async function cheapestFuelBlock(): Promise<number | null> {
  const prices = await getHubPrices(DEFAULT_TRADE_HUB, [...FUEL_BLOCK_TYPE_IDS]).catch(() => null);
  const sells = [...(prices?.values() ?? [])]
    .map((price) => price.sellMin)
    .filter((price): price is number => price !== null && price > 0);
  return sells.length === 0 ? null : Math.min(...sells);
}

async function corpJobs(): Promise<Map<number, ServiceJob[]>> {
  const readers = await accountCorpReaders(
    'canReadIndustry',
    useActiveCharacter.getState().activeCharacterId ?? undefined
  ).catch(() => new Map<number, number>());
  const settled = await Promise.allSettled(
    [...readers].map(async ([corporationId, characterId]) => {
      const { cached } = await loadCorporationIndustryJobsWithCompleted(characterId, corporationId);
      return cached && !cached.truncated ? ([corporationId, cached.data] as const) : null;
    })
  );
  return new Map(
    settled.flatMap((outcome) =>
      outcome.status === 'fulfilled' && outcome.value ? [outcome.value] : []
    )
  );
}

export async function loadServiceFacts(
  structures: readonly StructureSource[],
  nowMs: number
): Promise<Map<number, ServiceFact[]>> {
  const withServices = structures.filter(
    (structure) => !structure.tower && structure.services.length > 0
  );
  if (withServices.length === 0) return new Map();
  const structureTypeIds = [
    ...new Set(withServices.flatMap((structure) => structure.typeId ?? [])),
  ];
  const [moduleRates, bonuses, blockPrice, jobsByCorp] = await Promise.all([
    Promise.all(
      SERVICE_MODULE_TYPE_IDS.map(
        async (id) => [id, await typeAttribute(id, SERVICE_FUEL_ATTRIBUTE_ID)] as const
      )
    ),
    Promise.all(
      structureTypeIds.map(
        async (id) => [id, await typeAttribute(id, SERVICE_ROLE_BONUS_ATTRIBUTE_ID)] as const
      )
    ),
    cheapestFuelBlock(),
    corpJobs(),
  ]);
  const baseFuelPerHour = new Map(
    moduleRates.flatMap(([id, rate]) => (rate === undefined ? [] : [[id, rate] as const]))
  );
  const roleBonus = new Map(bonuses);
  return new Map(
    withServices.map((structure) => [
      structure.structureId,
      serviceFacts({
        structureId: structure.structureId,
        services: structure.services,
        baseFuelPerHour,
        roleBonusPercent: roleBonus.get(structure.typeId ?? 0) ?? 0,
        blockPrice,
        jobs:
          structure.corporationId === undefined
            ? null
            : (jobsByCorp.get(structure.corporationId) ?? null),
        nowMs,
      }),
    ])
  );
}
