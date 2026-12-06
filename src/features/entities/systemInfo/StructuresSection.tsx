import { useTranslation } from 'react-i18next';
import { listCachedStructurePlaces } from '@/features/character/structures';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';
import { withoutSystemName } from './withoutSystemName';

export function StructuresSection({
  systemId,
  systemName,
}: {
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  const load = useKeyedLoad(String(systemId), () =>
    listCachedStructurePlaces().then((places) =>
      places
        .filter((place) => place.systemId === systemId)
        .sort((a, b) => a.name.localeCompare(b.name))
    )
  );
  const structures = load.data ?? [];
  if (structures.length === 0) return null;
  return (
    <InfoSection title={t('placeInfo.system.structures')} meta={structures.length}>
      <ul className="space-y-1 text-sm">
        {structures.map((structure) => (
          <li key={structure.id}>
            <PlaceLink id={structure.id}>{withoutSystemName(structure.name, systemName)}</PlaceLink>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-text-dim">{t('placeInfo.system.structuresNote')}</p>
    </InfoSection>
  );
}
