import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataAgeBadge } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { openWarsOf, type WarEntityIds } from '@/engine/wars';
import { AllianceLink, CorporationLink } from '@/features/entities';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadActiveWarsList } from './activeWars';
import { partyEntity } from './partyEntity';
import { usePartyName } from './usePartyName';

export const AT_WAR_NAMED = 3;

function Opponent({ party }: { party: WarEntityIds }) {
  const entity = partyEntity(party);
  const name = usePartyName(party);
  if (entity === null) return <span>{name}</span>;
  const Link = entity.kind === 'alliance' ? AllianceLink : CorporationLink;
  return <Link id={entity.id}>{name}</Link>;
}

export function AtWarFact({ corporationId, allianceId }: WarEntityIds) {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const [showAll, setShowAll] = useState(false);
  const load = useCallback(() => loadActiveWarsList(), []);
  const list = useAsyncLoad(load).data ?? null;
  const hit = list === null ? null : openWarsOf(list.wars, { corporationId, allianceId }, now);
  if (list === null || hit === null) return null;

  const named = showAll ? hit.opponents : hit.opponents.slice(0, AT_WAR_NAMED);
  const more = hit.opponents.length - named.length;
  const counts = [
    hit.active > 0 ? t('wars.atWar.active', { count: hit.active }) : null,
    hit.pending > 0 ? t('wars.atWar.pending', { count: hit.pending }) : null,
  ].filter((part) => part !== null);

  return (
    <>
      <dt className={`${eyebrowClassName} text-warning`}>{t('wars.atWar.label')}</dt>
      <dd className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="tabular-nums">{counts.join(', ')}</span>
        <ul className="contents">
          {named.map((party, index) => (
            <li key={`${party.allianceId ?? ''}:${party.corporationId ?? ''}`} className="min-w-0">
              <Opponent party={party} />
              {index < named.length - 1 || more > 0 ? ',' : ''}
            </li>
          ))}
        </ul>
        {more > 0 && (
          <button type="button" onClick={() => setShowAll(true)} className={inlineLinkClassName}>
            {t('wars.atWar.more', { count: more })}
          </button>
        )}
        <DataAgeBadge
          date={new Date(list.updatedAt)}
          note={t('wars.atWar.ageNote')}
          alwaysVisible
        />
      </dd>
    </>
  );
}
