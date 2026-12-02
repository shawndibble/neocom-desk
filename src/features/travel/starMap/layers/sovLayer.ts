import i18n from 'i18next';
import { conditionalFetch, GLOBAL_CACHE_CHARACTER_ID, loadWithCache } from '@/esi/cache';
import { getSovereigntySystems } from '@/esi/endpoints';
import {
  OTHER_ALLIANCE_COLOR,
  regionMainHolders,
  SOV_HUES,
  topHolders,
} from '@/engine/starMap/layerScales';
import { resolveNames } from '@/features/character/names';
import { ageNote } from './layerParts';
import { defineLayer, type LegendEntry } from './types';
import { useLayerFeed } from './useLayerFeed';

interface SovValue {
  allianceId: number;
  rank: number | null;
  name: string | null;
  namesFailed: boolean;
}

const NO_SOV_RING = '#586c86';

const colorOf = (v: SovValue) => (v.rank === null ? OTHER_ALLIANCE_COLOR : SOV_HUES[v.rank]);

export async function loadSov() {
  const { fetchLive, conditional } = conditionalFetch(getSovereigntySystems);
  const result = await loadWithCache(GLOBAL_CACHE_CHARACTER_ID, 'sovereignty-systems', fetchLive, {
    conditional,
  });
  if (result === null) throw new Error('unavailable');
  const claims = result.data.solar_systems.flatMap((s) => {
    const allianceId = s.claim?.alliance?.alliance_id;
    return allianceId === undefined ? [] : [{ systemId: s.solar_system_id, allianceId }];
  });
  const top = topHolders(claims.map((c) => c.allianceId));
  const names = await resolveNames(claims.map((c) => c.allianceId)).catch(() => null);
  const values = new Map<number, SovValue>(
    claims.map((c) => {
      const rank = top.indexOf(c.allianceId);
      return [
        c.systemId,
        {
          allianceId: c.allianceId,
          rank: rank < 0 ? null : rank,
          name: names?.get(c.allianceId) ?? null,
          namesFailed: names === null,
        },
      ];
    })
  );
  return { values, fetchedAt: result.fetchedAt };
}

export default defineLayer<SovValue>({
  id: 'sov',
  order: 40,
  labelKey: 'travel.starMap.layer.sov',
  useData: () => useLayerFeed(loadSov),
  dot: (_s, v) => (v ? { fill: colorOf(v), r: 3 } : { fill: null, r: 2.5, ring: NO_SOV_RING }),
  figure: (_s, v) =>
    v
      ? {
          text:
            v.name ??
            i18n.t(
              v.namesFailed ? 'travel.starMap.unknownAlliance' : 'travel.starMap.otherAlliance'
            ),
          color: colorOf(v),
        }
      : null,
  regionTint: (data, systems) => {
    const claims = systems.flatMap((s) => {
      const v = data.values.get(s.id);
      return v ? [{ regionId: s.regionId, allianceId: v.allianceId }] : [];
    });
    const byAlliance = new Map([...data.values.values()].map((v) => [v.allianceId, v]));
    return new Map(
      [...regionMainHolders(claims)].map(([regionId, id]) => [
        regionId,
        colorOf(byAlliance.get(id)!),
      ])
    );
  },
  legend: (data, t) => {
    const top = new Map<number, SovValue>();
    for (const v of data.values.values()) if (v.rank !== null) top.set(v.rank, v);
    const named: LegendEntry[] = [...top.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([rank, v]) => ({
        color: SOV_HUES[rank],
        label: v.name ?? t('travel.starMap.unnamedAlliance'),
      }));
    return [
      ...named,
      { color: OTHER_ALLIANCE_COLOR, label: t('travel.starMap.otherAlliance') },
      { color: NO_SOV_RING, ring: true, label: t('travel.starMap.noSov') },
    ];
  },
  ageNote: ageNote('travel.starMap.currentWindow'),
});
