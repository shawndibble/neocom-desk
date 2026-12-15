import { resistPct, unheatedIfChanged } from '@/engine/fittings/stats';
import type { AdaptedHardener, FittingStats } from '@/engine/fittings/types';
import type { ResistRow } from './ResistTable';
import { RESIST_TYPES, RESONANCE_KEY, formatEhp } from './resistFormat';
import { fmt0 } from './fixedFormat';
import type { Translate } from '@/lib/translate';

export function resistRows(
  s: FittingStats,
  adaptedHardeners: readonly AdaptedHardener[],
  profileName: string,
  t: Translate
): ResistRow[] {
  const layers = [
    { key: 'shield' as const, label: t('fittings.stats.shield'), layer: s.shield },
    { key: 'armor' as const, label: t('fittings.stats.armor'), layer: s.armor },
    { key: 'hull' as const, label: t('fittings.stats.hull'), layer: s.hull },
  ];
  const rows: ResistRow[] = [];
  for (const { key, label, layer } of layers) {
    const unheated: NonNullable<ResistRow['unheated']> = {};
    for (const type of RESIST_TYPES) {
      const was = unheatedIfChanged(s, (x) => fmt0(resistPct(x[key][RESONANCE_KEY[type]])));
      if (was !== null) unheated[type] = `${was}%`;
    }
    const wasEhp = unheatedIfChanged(s, (x) => formatEhp(x[key].ehp));
    if (wasEhp !== null) unheated.ehp = wasEhp;
    rows.push({
      key,
      label,
      sub: t('fittings.stats.layerHp', { hp: fmt0(layer.hp) }),
      resonances: layer,
      ehp: layer.ehp,
      unheated,
    });
  }
  adaptedHardeners.forEach(({ layer, resonances }, index) =>
    rows.push({
      key: `hardener-${index}`,
      label: t(layer === 'shield' ? 'fittings.stats.rshRow' : 'fittings.stats.rahRow'),
      sub: profileName,
      resonances,
      tone: 'note',
    })
  );
  return rows;
}
