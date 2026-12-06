import { contestedQuarters, FW_COLORS } from '@/engine/starMap/layerScales';
import { EMPIRE_FACTION_IDS, type EmpireFaction } from '@/engine/empireFactions';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import { TEXT } from '../canvasKit';
import { fwFigureText, loadFwSystems } from '../fwData';
import { ageNote } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';

const FACTIONS = Object.keys(EMPIRE_FACTION_IDS) as EmpireFaction[];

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
