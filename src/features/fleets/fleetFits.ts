import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { fittingToEft } from '@/engine/fittings/eftExport';
import type { HullRef } from '@/engine/fittings/improve';
import { fitSkillVerdict } from '@/engine/fittings/fitSkillVerdict';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import { shareToFitting } from '@/engine/fittings/shareMapper';
import { fittingRequirementTypeIds } from '@/engine/fittings/skillGaps';
import type { Fitting } from '@/engine/fittings/types';
import { fitMatch, type FleetFitMatch } from '@/engine/fleets/fits';
import type { FleetFit, FleetSkillReport } from '@/engine/fleets/types';
import { doctrineFitFromEft, doctrineFitFromFitting } from '@/engine/srpDoctrineFit';
import { loadMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import { fitVerdictSources } from '@/features/fittings/usePopularFitVerdicts';
import { loadItemNameMap } from '@/features/skills/typeCatalog';
import { idSetKey } from '@/lib/idSetKey';
import { typeNameOr } from '@/lib/typeNameOr';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadFittingSlots, loadTypes } from '@/sde/loadSde';

export interface FleetCatalog {
  fromEft: (text: string) => Fitting | null;
  toEft: (fitting: Fitting) => string;
  typeName: (typeId: number) => string;
  hullOf: (typeId: number) => HullRef | undefined;
  match: (fitting: Fitting, fits: readonly FleetFit[]) => FleetFitMatch;
}

export function useFleetCatalog(): FleetCatalog | undefined {
  const { t } = useTranslation();
  const load = useCallback(async (): Promise<FleetCatalog> => {
    const [typeByName, slots, mutaplasmids, types] = await Promise.all([
      loadItemNameMap(),
      loadFittingSlots(),
      loadMutaplasmidLookup().catch(() => undefined),
      loadTypes(),
    ]);
    const typeName = (typeId: number) => typeNameOr(t, types[String(typeId)]?.name, typeId);
    const fromEft = (text: string) => {
      const loaded = doctrineFitFromEft(text, typeByName, slots, mutaplasmids);
      return loaded.ok ? loaded.fitting : null;
    };
    return {
      fromEft,
      typeName,
      hullOf: (typeId) => {
        const type = types[String(typeId)];
        return type && { typeId, groupId: type.groupID };
      },
      toEft: (fitting) => fittingToEft(fitting, typeName),
      match: (fitting, fits) =>
        fitMatch(
          doctrineFitFromFitting(fitting),
          fits.flatMap((fit) => {
            const allowed = fromEft(fit.eft);
            return allowed ? [{ id: fit.id, snapshot: doctrineFitFromFitting(allowed) }] : [];
          })
        ),
    };
  }, [t]);
  return useKeyedLoad('fleetCatalog', load).data;
}

export async function fittingFromCode(code: string, name: string): Promise<Fitting | null> {
  const decoded = await decodeFittingShare(code);
  return decoded.ok ? { ...shareToFitting(decoded.value, name), name } : null;
}

export interface FitSkillInput {
  id: string;
  fitting: Fitting;
}

export async function checkFitSkills(
  characterId: number,
  fits: readonly FitSkillInput[]
): Promise<ReadonlyMap<string, FleetSkillReport['missing']>> {
  const typeIds = [...new Set(fits.flatMap((fit) => fittingRequirementTypeIds(fit.fitting)))];
  const [skillLevels, requirementsByType, skills] = await Promise.all([
    fitVerdictSources.skillLevels(characterId),
    fitVerdictSources.requirements(typeIds),
    fitVerdictSources.skills(),
  ]);
  return new Map(
    fits.flatMap((fit) => {
      const verdict = fitSkillVerdict(fittingRequirementTypeIds(fit.fitting), {
        requirementsByType,
        skillLevels,
        skills,
        cloneState: 'omega',
      });
      if (verdict.kind === 'unknown') return [];
      const missing =
        verdict.kind === 'canFly'
          ? []
          : verdict.skills.map((s) => ({ skillTypeId: s.skillTypeID, level: s.targetLevel }));
      return [[fit.id, missing] as const];
    })
  );
}

export function useFitSkills(characterId: number | null, fits: readonly FitSkillInput[]) {
  const key =
    characterId === null || fits.length === 0
      ? null
      : `${characterId}:${fits.map((fit) => fit.id).join(',')}:${idSetKey(
          fits.flatMap((fit) => fittingRequirementTypeIds(fit.fitting))
        )}`;
  const load = useCallback(
    () => checkFitSkills(characterId!, fits),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
  return useKeyedLoad(key, load).data;
}
