import { useTranslation } from 'react-i18next';
import { PlaceLink } from '@/features/entities';

export function StationNameLink({
  locationId,
  name,
}: {
  locationId: number;
  name: string | null | undefined;
}) {
  const { t } = useTranslation();
  return name ? <PlaceLink id={locationId}>{name}</PlaceLink> : <>{t('market.unknownStructure')}</>;
}
