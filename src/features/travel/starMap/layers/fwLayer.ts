import i18n from 'i18next';
import { contestedQuarters, FW_COLORS } from '@/engine/starMap/layerScales';
import { clamp } from '@/engine/math';
import { EMPIRE_FACTION_IDS, empireFactionOf, type EmpireFaction } from '@/engine/empireFactions';
import { getFactionWarfareSystems, type FactionWarfareSystem } from '@/esi/endpoints';
import { TEXT } from '../canvasKit';
import { ageNote, loadGlobalCached } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';

interface FwValue {
  faction: EmpireFaction;
  contested: number;
  vulnerable: boolean;
}

async function load() {
  const result = await loadGlobalCached<FactionWarfareSystem[]>('fw-systems', (options) =>
    getFactionWarfareSystems(options)
  );
  const values = new Map<number, FwValue>();
  for (const s of result.data) {
    const faction = empireFactionOf(s.occupier_faction_id);
    if (faction === null) continue;
    const fraction =
      s.victory_points_threshold > 0 ? s.victory_points / s.victory_points_threshold : 0;
    values.set(s.solar_system_id, {
      faction,
      contested: clamp(Math.round(fraction * 100), 0, 100),
      vulnerable: s.contested === 'vulnerable',
    });
  }
  return { values, fetchedAt: result.fetchedAt };
}

const FACTIONS = Object.keys(EMPIRE_FACTION_IDS) as EmpireFaction[];

export default defineLayer<FwValue>({
  id: 'factionWarfare',
  order: 50,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load,
  dot: (_s, v) => {
    if (!v) return { fill: FAINT_DOT, r: 2 };
    const color = FW_COLORS[v.faction];
    if (v.vulnerable) return { fill: color, r: 4.5, ring: TEXT };
    const quarters = contestedQuarters(v.contested / 100);
    return quarters === 0
      ? { fill: color, r: 3 }
      : { fill: color, r: 3, ring: color, arc: quarters / 4 };
  },
  figure: (_s, v) =>
    v
      ? {
          text: i18n.t(
            v.vulnerable ? 'travel.starMap.fwFigureVulnerable' : 'travel.starMap.fwFigure',
            {
              faction: i18n.t(`travel.starMap.faction.${v.faction}`),
              contested: v.contested,
            }
          ),
          color: FW_COLORS[v.faction],
        }
      : null,
  legend: (_data, t) => [
    ...FACTIONS.map((f) => ({ color: FW_COLORS[f], label: t(`travel.starMap.faction.${f}`) })),
    { color: TEXT, ring: true, label: t('travel.starMap.vulnerable') },
    { color: FAINT_DOT, label: t('travel.starMap.notInWarzone') },
  ],
  ageNote: ageNote('travel.starMap.fwWindow'),
});
