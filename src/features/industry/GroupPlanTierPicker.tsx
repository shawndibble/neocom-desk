import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { BuildPlanRecord } from '@/db';
import type { AcquisitionTier, IndustryBlueprint } from '@/engine/industry/types';
import { usePricePercentFor } from '@/features/market/pagePricePercents';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { PiData } from '@/sde/types';
import { buildItemMenuProps } from './buildItemMenuProps';
import type { BuildPlanPricingInputs } from './buildPlanPricingInputs';
import { PlanAcquisitionPicker, type PlanAcquisitionPickerProps } from './PlanAcquisitionPicker';
import { loadPlanSnapshots } from './planSnapshots';
import { planOwnedBlueprints } from './resolveBuildPlan';

type GroupPlanTierPickerProps = Pick<
  PlanAcquisitionPickerProps,
  | 'catalog'
  | 'ownedBlueprints'
  | 'modifiers'
  | 'onSourcingChange'
  | 'onRunsChange'
  | 'onSearchBpcSourcing'
  | 'onClose'
> & {
  plan: BuildPlanRecord;
  blueprint: IndustryBlueprint;
  pi: PiData | null;
  pricingInputs: BuildPlanPricingInputs;
  currentTier: AcquisitionTier | null;
};

export function GroupPlanTierPicker({
  plan,
  blueprint,
  pi,
  pricingInputs,
  catalog,
  ownedBlueprints,
  onSearchBpcSourcing,
  ...rest
}: GroupPlanTierPickerProps) {
  const pricePercent = usePricePercentFor('industry');
  const { corpBlueprints } = pricingInputs;
  const latest = useRef({ plan, blueprint });
  useEffect(() => {
    latest.current = { plan, blueprint };
  });
  const { characterId, hubId, buildSystemId, blueprintTypeID } = plan;
  const loadPrices = useCallback(async () => {
    const { plan, blueprint } = latest.current;
    const [priced] = loadPlanSnapshots(
      [{ plan: { ...plan, characterId, hubId, buildSystemId, blueprintTypeID }, blueprint }],
      { catalog, pi },
      pricePercent
    );
    const [snapshot, inventionMarket] = await Promise.all([
      priced!.snapshot,
      priced!.inventionMarket,
    ]);
    return { snapshot, inventionMarket };
  }, [characterId, hubId, buildSystemId, blueprintTypeID, catalog, pi, pricePercent]);
  const prices = useKeyedLoad(plan.id, loadPrices);
  const loaded = prices.status === 'ready' ? prices.data : null;
  const effectiveOwnedBlueprints = useMemo(
    () => planOwnedBlueprints(plan, ownedBlueprints, corpBlueprints),
    [plan, ownedBlueprints, corpBlueprints]
  );
  return (
    <PlanAcquisitionPicker
      {...rest}
      {...buildItemMenuProps(catalog, onSearchBpcSourcing)}
      plan={plan}
      blueprintTypeID={plan.blueprintTypeID}
      catalog={catalog}
      ownedBlueprints={ownedBlueprints}
      effectiveOwnedBlueprints={effectiveOwnedBlueprints}
      corpBlueprints={corpBlueprints}
      inventionMarket={loaded?.inventionMarket}
      snapshot={loaded?.snapshot ?? null}
      communityRows={pricingInputs.communityRows}
      onSearchBpcSourcing={onSearchBpcSourcing}
    />
  );
}
