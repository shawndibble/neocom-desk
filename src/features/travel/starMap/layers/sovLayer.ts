import i18n from 'i18next';
import { getSovereigntySystems } from '@/esi/endpoints';
import {
  OTHER_ALLIANCE_COLOR,
  regionMainHolders,
  sovMark,
  topHolders,
} from '@/engine/starMap/layerScales';
import { resolveNames } from '@/features/character/names';
import { SLATE } from '../canvasKit';
import { ageNote, loadGlobalCached } from './layerParts';
import { defineLayer, type LegendEntry } from './types';

interface SovValue {
  allianceId: number;
  rank: number | null;
  name: string | null;
  namesFailed: boolean;
}

const NO_SOV_RING = `${SLATE}99`;
const OTHER_KEY = 'other';
const NONE_KEY = 'none';

const markOf = (v: SovValue) =>
  v.rank === null ? { hue: OTHER_ALLIANCE_COLOR, hollow: false } : sovMark(v.rank);

const keyOf = (v: SovValue | undefined) =>
  v === undefined ? NONE_KEY : v.rank === null ? OTHER_KEY : String(v.allianceId);

export async function loadSov() {
  const result = await loadGlobalCached('sovereignty-systems', getSovereigntySystems);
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
  load: loadSov,
  dot: (_s, v) => {
    if (!v) return { fill: null, r: 2.5, ring: NO_SOV_RING };
    const { hue, hollow } = markOf(v);
    return hollow ? { fill: null, r: 3, ring: hue } : { fill: hue, r: 3 };
  },
  figure: (_s, v) =>
    v
      ? {
          text:
            v.name ??
            i18n.t(
              v.namesFailed ? 'travel.starMap.unknownAlliance' : 'travel.starMap.otherAlliance'
            ),
          color: markOf(v).hue,
        }
      : null,
  regionTint: (data, systems) => {
    const claims = systems.flatMap((s) => {
      const v = data.values.get(s.id);
      return v ? [{ regionId: s.regionId, allianceId: v.allianceId }] : [];
    });
    const byAlliance = new Map([...data.values.values()].map((v) => [v.allianceId, v]));
    return new Map(
      [...regionMainHolders(claims)].map(([regionId, id]) => {
        const { hue, hollow } = markOf(byAlliance.get(id)!);
        return [regionId, hollow ? `${hue}80` : hue];
      })
    );
  },
  legend: (data, t) => {
    const top = new Map<number, SovValue>();
    for (const v of data.values.values()) if (v.rank !== null) top.set(v.rank, v);
    const named: LegendEntry[] = [...top.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([rank, v]) => {
        const { hue, hollow } = sovMark(rank);
        return {
          key: keyOf(v),
          color: hue,
          ...(hollow && { ring: true }),
          label: v.name ?? t('travel.starMap.unnamedAlliance'),
        };
      });
    return [
      ...named,
      { key: OTHER_KEY, color: OTHER_ALLIANCE_COLOR, label: t('travel.starMap.otherAlliance') },
      { key: NONE_KEY, color: NO_SOV_RING, ring: true, label: t('travel.starMap.noSov') },
    ];
  },
  legendKey: keyOf,
  ageNote: ageNote('travel.starMap.currentWindow'),
});
