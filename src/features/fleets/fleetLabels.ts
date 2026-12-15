import type { FleetAudience } from '@/engine/fleets/types';
import type { Translate } from '@/lib/translate';

export function audienceLabel(audience: FleetAudience, t: Translate): string {
  if (audience.kind === 'private') return t('fleets.integrations.audiencePrivate');
  if (audience.kind === 'link') return t('fleets.integrations.audienceLink');
  return audience.name;
}
