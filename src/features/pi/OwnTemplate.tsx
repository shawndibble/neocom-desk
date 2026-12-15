import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { RecipeRank } from '@/engine/pi/planRecipes';
import { templateSources } from '@/engine/pi/templateSources';
import { writeToClipboard } from '@/lib/clipboard';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { colonyTemplateFile, downloadColonyTemplate } from './colonies/useColonyTemplate';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { loadPlanetName } from './names';
import { loadPiRosterSnapshot } from './roster';

async function loadOtherSources(characterId: number) {
  const { colonies } = await loadPiRosterSnapshot(characterId);
  const names = await Promise.all(
    colonies.map((colony) => loadPlanetName(colony.planet.planet_id).catch(() => null))
  );
  return colonies.map((colony, i) => ({ ...colony, planetName: names[i] }));
}

export function OwnTemplate({
  recipe,
  snapshot,
  characterId,
  ccSkill,
}: {
  recipe: RecipeRank;
  snapshot: GoalPlannerSnapshot;
  characterId: number;
  ccSkill: number | null;
}) {
  const { t } = useTranslation();
  const mdUp = useMediaQuery('(min-width: 48rem)');
  const { copied, flash } = useCopyFeedback<'copied' | 'copyFailed'>(2000);
  const load = useCallback(() => loadOtherSources(characterId), [characterId]);
  const { data } = useKeyedLoad(ccSkill === null ? null : String(characterId), load);
  const { layout } = recipe;
  if (!layout || !data || ccSkill === null) return null;

  const candidates = [
    ...snapshot.colonies.map((planet) => ({
      planet,
      detail: snapshot.details.get(planet.planet_id),
      planetName: snapshot.planetNames.get(planet.planet_id),
      characterName: null,
    })),
    ...data,
  ].flatMap(({ planet, detail, planetName, characterName }) =>
    detail
      ? [
          {
            planet,
            detail,
            level: planet.upgrade_level,
            colony: planetName ?? t('pi.planetLabel', { id: planet.planet_id }),
            characterName,
          },
        ]
      : []
  );
  const name = (level: number) => t('piColonies.template.name', { product: recipe.name, level });
  const [best] = templateSources(candidates, layout, ccSkill, snapshot.pi).flatMap((source) => {
    const json = colonyTemplateFile({
      planet: source.planet,
      detail: source.detail,
      pi: snapshot.pi,
      radiusKm: snapshot.planetRadiusKm.get(source.planet.planet_id) ?? null,
      name: name(source.level),
    });
    return json ? [{ ...source, json }] : [];
  });
  if (!best) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-text">
        {best.characterName === null
          ? t('piPlan.find.layoutFrom', { colony: best.colony })
          : t('piPlan.find.layoutFromAlt', {
              colony: best.colony,
              character: best.characterName,
            })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size={mdUp ? 'sm' : 'md'}
          className="w-full md:w-auto"
          onClick={() =>
            void writeToClipboard(best.json).then(
              () => flash('copied'),
              () => flash('copyFailed')
            )
          }
        >
          {copied === 'copied'
            ? t('piPlan.find.copied')
            : copied === 'copyFailed'
              ? t('piPlan.find.copyFailed')
              : t('piColonies.template.copy')}
        </Button>
        <Button
          size={mdUp ? 'sm' : 'md'}
          className="w-full md:w-auto"
          onClick={() => downloadColonyTemplate(name(best.level), best.json)}
        >
          {t('piColonies.template.download')}
        </Button>
      </div>
      <p className="text-[0.6875rem] text-text-dim">{t('piColonies.template.hint')}</p>
    </div>
  );
}
