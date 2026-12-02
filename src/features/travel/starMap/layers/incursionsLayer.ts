import i18n from 'i18next';
import {
  INCURSION_COLORS,
  INCURSION_ROLES,
  incursionRoles,
  type IncursionRole,
} from '@/engine/starMap/layerScales';
import { loadIncursions } from '@/features/travel/incursionsData';
import { loadStarMapModel } from '../useStarMapModel';
import { ageNote } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';
import { useLayerFeed } from './useLayerFeed';

async function load() {
  const [feed, model] = await Promise.all([loadIncursions(), loadStarMapModel()]);
  if (feed === null) throw new Error('incursions unavailable');
  const values = new Map<number, IncursionRole>();
  for (const entry of feed.entries) {
    const roles = incursionRoles(
      { staging: entry.staging_solar_system_id, infested: entry.infested_solar_systems },
      (id) => model.neighbours.get(id) ?? []
    );
    for (const [id, role] of roles) values.set(id, role);
  }
  return { values, fetchedAt: feed.fetchedAt ?? null };
}

export default defineLayer<IncursionRole>({
  id: 'incursions',
  order: 60,
  labelKey: 'travel.starMap.layer.incursions',
  useData: () => useLayerFeed(load),
  dot: (_s, v) =>
    v ? { fill: INCURSION_COLORS[v], r: 3.5, glow: true } : { fill: FAINT_DOT, r: 2 },
  figure: (_s, v) =>
    v ? { text: i18n.t(`travel.starMap.incursionRole.${v}`), color: INCURSION_COLORS[v] } : null,
  legend: (_data, t) => [
    ...INCURSION_ROLES.map((role) => ({
      color: INCURSION_COLORS[role],
      label: t(`travel.starMap.incursionRole.${role}`),
    })),
    { color: FAINT_DOT, label: t('travel.starMap.noIncursion') },
  ],
  ageNote: ageNote('travel.starMap.currentWindow'),
});
