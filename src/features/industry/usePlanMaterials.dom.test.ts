import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ResolvedMaterial } from '@/engine/industry/materialResolution';
import { EMPTY_BLUEPRINT_CATALOG } from './blueprintCatalog';
import { bought, built, GAS, SEAL } from './materialsGraphFixtures';
import type { ResolvedBuildPlan } from './resolveBuildPlan';
import { usePlanMaterials } from './usePlanMaterials';

function totalsFor(materials: ResolvedMaterial[]) {
  const { result } = renderHook(() =>
    usePlanMaterials({
      result: { materials } as NonNullable<ResolvedBuildPlan['result']>,
      catalog: EMPTY_BLUEPRINT_CATALOG,
      depth: new Map(),
      materialSourcing: undefined,
      materialPrices: { [SEAL]: 100 },
      makeOrBuyContext: null,
      recipeFor: () => null,
    })
  );
  return result.current;
}

describe('usePlanMaterials buy-instead total', () => {
  it('prices the built parts as bought, for the Costs comparison', () => {
    const totals = totalsFor([built(SEAL, 2, [bought(GAS, 5)])]);

    expect(totals.builtTopLevel).toHaveLength(1);
    expect(totals.buyInsteadTotal).toBe(200);
  });

  it('gives no comparison while a built part has no price to build from', () => {
    const part = { ...built(SEAL, 2, [bought(GAS, 5)]), unpriced: true };

    expect(totalsFor([part]).buyInsteadTotal).toBeNull();
  });
});
