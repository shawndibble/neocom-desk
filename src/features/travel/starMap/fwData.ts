import i18n from 'i18next';
import { parseFwSystems, type FwSystemState } from '@/engine/starMap/fwNearest';
import { getFactionWarfareSystems, type FactionWarfareSystem } from '@/esi/endpoints';
import { loadGlobalCached } from './layers/layerParts';

export async function loadFwSystems() {
  const result = await loadGlobalCached<FactionWarfareSystem[]>('fw-systems', (options) =>
    getFactionWarfareSystems(options)
  );
  return { values: parseFwSystems(result.data), fetchedAt: result.fetchedAt };
}

export const fwFigureText = (v: FwSystemState) =>
  i18n.t(v.vulnerable ? 'travel.starMap.fwFigureVulnerable' : 'travel.starMap.fwFigure', {
    faction: i18n.t(`travel.starMap.faction.${v.faction}`),
    contested: v.contested,
  });
