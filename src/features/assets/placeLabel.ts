import type { EngineAsset } from '@/engine/assetTree';
import type { Translate } from '@/lib/translate';

export function placeLabel(
  locationType: Exclude<EngineAsset['location_type'], 'item'>,
  locationId: number,
  name: string | null | undefined,
  t: Translate
): string {
  if (locationType === 'station') return name ?? t('assets.stationLabel', { id: locationId });
  if (locationType === 'solar_system') {
    return name
      ? t('assets.inSpaceNamedLabel', { name })
      : t('assets.inSpaceLabel', { id: locationId });
  }
  return name ?? t('assets.structureLabel', { id: locationId });
}
