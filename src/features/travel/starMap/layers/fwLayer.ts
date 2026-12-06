import i18n from 'i18next';
import { contestedQuarters, FW_COLORS } from '@/engine/starMap/layerScales';
import { EMPIRE_FACTION_IDS, type EmpireFaction } from '@/engine/empireFactions';
import { parseFwSystems, type FwSystemState } from '@/engine/starMap/fwNearest';
import { getFactionWarfareSystems, type FactionWarfareSystem } from '@/esi/endpoints';
import { TEXT } from '../canvasKit';
import { ageNote, loadGlobalCached } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';

export async function loadFwSystems() {
  const result = await loadGlobalCached<FactionWarfareSystem[]>('fw-systems', (options) =>
    getFactionWarfareSystems(options)
  );
  return { values: parseFwSystems(result.data), fetchedAt: result.fetchedAt };
}

const FACTIONS = Object.keys(EMPIRE_FACTION_IDS) as EmpireFaction[];

export const fwFigureText = (v: FwSystemState) =>
  i18n.t(v.vulnerable ? 'travel.starMap.fwFigureVulnerable' : 'travel.starMap.fwFigure', {
    faction: i18n.t(`travel.starMap.faction.${v.faction}`),
    contested: v.contested,
  });

export default defineLayer<FwSystemState>({
  id: 'factionWarfare',
  order: 50,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: loadFwSystems,
  dot: (_s, v) => {
    if (!v) return { fill: FAINT_DOT, r: 2 };
    const color = FW_COLORS[v.faction];
    if (v.vulnerable) return { fill: color, r: 4.5, ring: TEXT };
    const quarters = contestedQuarters(v.contested / 100);
    return quarters === 0
      ? { fill: color, r: 3 }
      : { fill: color, r: 3, ring: color, arc: quarters / 4 };
  },
  figure: (_s, v) => (v ? { text: fwFigureText(v), color: FW_COLORS[v.faction] } : null),
  legend: (_data, t) => [
    ...FACTIONS.map((f) => ({ color: FW_COLORS[f], label: t(`travel.starMap.faction.${f}`) })),
    { color: TEXT, ring: true, label: t('travel.starMap.vulnerable') },
    { color: FAINT_DOT, label: t('travel.starMap.notInWarzone') },
  ],
  ageNote: ageNote('travel.starMap.fwWindow'),
});
