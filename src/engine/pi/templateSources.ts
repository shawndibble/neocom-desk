import type { CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { factorySchematicId } from '@/engine/pi/colonyPins';
import { productBySchematicId } from '@/engine/pi/productMap';
import type { RecipeLayout } from '@/engine/pi/planRecipes';

export interface TemplateCandidate {
  detail: CharacterPlanetDetail;
  level: number;
}

const sameIds = (a: ReadonlySet<number | undefined>, b: readonly number[]) =>
  a.size === new Set(b).size && b.every((id) => a.has(id));

export function templateSources<T extends TemplateCandidate>(
  candidates: readonly T[],
  recipe: Pick<RecipeLayout, 'extracts' | 'makes'>,
  ccSkill: number,
  pi: PiData
): T[] {
  const productBySchematic = productBySchematicId(pi);
  const makes = recipe.makes.map((make) => make.typeId);
  return candidates
    .filter(({ detail, level }) => {
      if (level > ccSkill) return false;
      const extracted = new Set<number | undefined>();
      const made = new Set<number | undefined>();
      for (const pin of detail.pins) {
        const schematicId = factorySchematicId(pin);
        if (schematicId !== undefined) made.add(productBySchematic.get(schematicId));
        else if (pin.extractor_details) extracted.add(pin.extractor_details.product_type_id);
      }
      return sameIds(extracted, recipe.extracts) && sameIds(made, makes);
    })
    .sort((a, b) => b.level - a.level);
}
