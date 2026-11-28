import type { Translate } from '@/lib/translate';
import { standingTier } from '@/components/ui/standingTier';
import type { EffectiveStanding } from './contactStandings';

export function standingLabel(t: Translate, standing: EffectiveStanding | null): string | null {
  if (standing === null) return null;
  const tier = t(`contacts.tier.${standingTier(standing.standing)}`);
  if (standing.owner !== 'personal') {
    return t(`contacts.standingSummaryOrg.${standing.owner}`, {
      tier,
      value: standing.standing,
      target: t(`contacts.target.${standing.source}`),
    });
  }
  return standing.source !== 'character'
    ? t('contacts.standingSummaryInherited', {
        tier,
        value: standing.standing,
        source: t(`contacts.source.${standing.source}`),
      })
    : t('contacts.standingSummaryOwn', { tier, value: standing.standing });
}
