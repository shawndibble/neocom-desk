import type { StatChangeKey } from '@/engine/fittings/variationDelta';
import type { Translate } from '@/lib/translate';

const VALUE = '\u0000';

export function statUnit(key: StatChangeKey, t: Translate): string {
  const [, trail = ''] = t(`fittings.variations.stat.${key}`, { value: VALUE }).split(VALUE);
  return trail;
}
