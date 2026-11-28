import { useTranslation } from 'react-i18next';
import type { EffectiveStanding } from '@/features/character/contactStandings';

export function PilotStandingNote({
  standing,
  className,
}: {
  standing: EffectiveStanding;
  className: string;
}) {
  const { t } = useTranslation();
  const target = t(`contacts.target.${standing.source}`);
  if (standing.owner !== 'personal') {
    return <span className={className}>{t(`contacts.setBy.${standing.owner}`, { target })}</span>;
  }
  if (standing.source === 'character') return null;
  return <span className={className}>{target}</span>;
}
