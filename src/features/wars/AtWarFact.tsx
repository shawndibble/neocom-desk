import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textActionClassName } from '@/components/ui';
import { openWarsOf, warPartyKey, type WarEntityIds } from '@/engine/wars';
import { resolveNames } from '@/features/character/names';
import { statusWordClassName } from '@/features/character/publicInfoStyles';
import { AllianceLink, CorporationLink } from '@/features/entities';
import { formatAge } from '@/lib/age';
import { useAsyncLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { loadActiveWarsList } from './activeWars';
import { partyEntity } from './partyEntity';

const NAMED = 3;
const NO_NAMES: ReadonlyMap<number, string> = new Map();

function Opponent({ party, names }: { party: WarEntityIds; names: ReadonlyMap<number, string> }) {
  const entity = partyEntity(party);
  if (entity === null) return <span>—</span>;
  const Link = entity.kind === 'alliance' ? AllianceLink : CorporationLink;
  return <Link id={entity.id}>{names.get(entity.id) ?? `#${entity.id}`}</Link>;
}

export function AtWarFact({ corporationId, allianceId }: WarEntityIds) {
  const { t } = useTranslation();
  const now = useNow();
  const listId = useId();
  const [showAll, setShowAll] = useState(false);
  const list = useAsyncLoad(loadActiveWarsList).data ?? null;
  const wars = list === null ? null : openWarsOf(list.wars, { corporationId, allianceId }, now);
  const shown = wars === null ? [] : showAll ? wars.opponents : wars.opponents.slice(0, NAMED);
  const ids = shown.flatMap((party) => partyEntity(party)?.id ?? []).join(',');
  const names =
    useKeyedLoad(ids === '' ? null : ids, () => resolveNames(ids.split(',').map(Number))).data ??
    NO_NAMES;
  if (list === null || wars === null) return null;

  const hidden = wars.opponents.length - NAMED;
  const active = t('wars.atWar.active', { count: wars.active });
  const pending = t('wars.atWar.pending', { count: wars.pending });

  return (
    <>
      <dt className={`${statusWordClassName} text-warning`}>{t('wars.atWar.label')}</dt>
      <dd className="min-w-0 space-y-1">
        <p className="tabular-nums">
          {wars.active > 0 && wars.pending > 0
            ? t('wars.atWar.both', { active, pending })
            : t('wars.atWar.one', { part: wars.active > 0 ? active : pending })}
        </p>
        <ul id={listId} className="flex flex-wrap gap-x-3 gap-y-1">
          {shown.map((party) => (
            <li key={warPartyKey(party)} className="min-w-0">
              <Opponent party={party} names={names} />
            </li>
          ))}
        </ul>
        {hidden > 0 && (
          <button
            type="button"
            aria-expanded={showAll}
            aria-controls={listId}
            onClick={() => setShowAll((open) => !open)}
            className={textActionClassName('min-h-6 w-fit')}
          >
            {showAll ? t('wars.atWar.fewer') : t('wars.atWar.more', { count: hidden })}
          </button>
        )}
        <p className="text-xs text-text-dim">
          {t('wars.atWar.listAge', { age: formatAge(now - list.updatedAt, t) })}
        </p>
      </dd>
    </>
  );
}
