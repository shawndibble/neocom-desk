import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { loadStationById } from '@/features/places';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadAgents } from '@/sde/agents';
import { loadNpcCorporations } from '@/sde/npcCorporations';
import { CorporationLink } from './EntityLink';

export function StationInfoRows({ stationId }: { stationId: number }) {
  const { t } = useTranslation();
  const station = useAsyncLoad(loadStationById).data?.get(stationId);
  const corporations = useAsyncLoad(loadNpcCorporations).data;
  const agents = useAsyncLoad(loadAgents).data;
  const ownerId = station?.ownerCorporationId;
  const owner = ownerId === undefined ? undefined : corporations?.corporationById(ownerId);
  const agentsHere = useMemo(
    () => agents?.agents.filter((a) => a.stationId === stationId) ?? [],
    [agents, stationId]
  );
  return (
    <>
      {owner && (
        <>
          <dt className="text-text-dim">{t('placeInfo.owner')}</dt>
          <dd>
            <CorporationLink id={owner.id}>{owner.name}</CorporationLink>
          </dd>
        </>
      )}
      {station && station.services.length > 0 && (
        <>
          <dt className="text-text-dim">{t('placeInfo.services')}</dt>
          <dd className="flex flex-wrap gap-1">
            {station.services.map((service) => (
              <Pill key={service}>{t(`travel.starMap.nearest.service.${service}`)}</Pill>
            ))}
          </dd>
        </>
      )}
      {agents && agentsHere.length > 0 && (
        <>
          <dt className="text-text-dim">{t('placeInfo.agents')}</dt>
          <dd>
            <ul className="space-y-0.5">
              {agentsHere.map((a) => (
                <li key={a.id}>
                  {t('placeInfo.agent', {
                    name: a.name,
                    level: a.level,
                    division: agents.divisionName(a.divisionId) ?? '',
                  })}
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}
    </>
  );
}
