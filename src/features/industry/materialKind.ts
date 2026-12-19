import type { MadeMaterialKind } from '@/engine/industry/groupSummary';
import { isP0 } from '@/engine/pi/chain';
import type { PiData } from '@/sde/types';
import type { BlueprintCatalog } from './blueprintCatalog';
import { materialRecipe } from './recipes';

export function materialKindOf(
  catalog: BlueprintCatalog,
  pi: PiData | null
): (typeID: number) => MadeMaterialKind | null {
  return (typeID) => {
    const recipe = materialRecipe(typeID, { catalog, pi, ownedBlueprints: [] });
    if (recipe) return recipe.method === 'planetary' ? 'planetary' : 'component';
    return pi && isP0(typeID, pi) ? 'planetary' : null;
  };
}
