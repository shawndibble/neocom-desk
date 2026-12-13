import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  entityLinkClassName,
  LoadFailedState,
  Spinner,
  ValueList,
  ValueRow,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { useCharacters } from '@/features/character/useCharacters';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { DAY_MS } from '@/lib/age';
import { formatDuration } from '@/lib/duration';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadPublicChecks } from './publicChecks';
import { PilotName } from './parts';

const NEW_CORP_MS = 7 * DAY_MS;

export function PublicCheckCard({ pilotId, name }: { pilotId: number; name: string }) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const characters = useCharacters();
  const { capabilities } = useCorpAccess();
  const canVet = capabilities.canVet;
  const accountKey = characters.map((c) => c.characterId).join(',');
  const loader = useCallback(
    () =>
      loadPublicChecks(pilotId, {
        characterId,
        accountIds: accountKey === '' ? [] : accountKey.split(',').map(Number),
        canVet,
      }),
    [pilotId, characterId, accountKey, canVet]
  );
  const load = useKeyedLoad(`${pilotId}:${characterId}:${accountKey}:${canVet}`, loader);
  const checks = load.data;
  const unknown = t('fleets.signups.checks.unknown');
  const count = (value: number | null) => value ?? unknown;
  const newCorp = checks?.inCorpMs != null && checks.inCorpMs < NEW_CORP_MS;
  const hostile = !!checks?.killedOurs;

  return (
    <div className="space-y-3 text-sm">
      <PilotName characterId={pilotId} name={name} />
      {load.status === 'loading' && <Spinner label={t('common.loading')} showLabel />}
      {load.status === 'failed' && <LoadFailedState onRetry={load.retry} />}
      {checks && (
        <>
          {(newCorp || hostile) && (
            <ul className="flex flex-wrap gap-1">
              {newCorp && (
                <li>
                  <Pill tone="warning">{t('fleets.signups.checks.newCorp')}</Pill>
                </li>
              )}
              {hostile && (
                <li>
                  <Pill tone="warning">{t('fleets.signups.checks.killedOurs')}</Pill>
                </li>
              )}
            </ul>
          )}
          <ValueList variant="plain">
            <ValueRow
              label={t('fleets.signups.checks.corporation')}
              value={checks.corporationName ?? unknown}
            />
            <ValueRow
              label={t('fleets.signups.checks.inItFor')}
              value={checks.inCorpMs === null ? unknown : formatDuration(checks.inCorpMs / 1000)}
              tone={newCorp ? 'warning' : 'default'}
            />
            <ValueRow
              label={t('fleets.signups.checks.before')}
              value={
                checks.recentCorps === null
                  ? unknown
                  : t('fleets.signups.checks.corpsInSixMonths', { count: checks.recentCorps })
              }
            />
            <ValueRow label={t('fleets.signups.checks.kills')} value={count(checks.kills)} />
            <ValueRow label={t('fleets.signups.checks.losses')} value={count(checks.losses)} />
            {checks.killedOurs !== null && (
              <ValueRow
                label={t('fleets.signups.checks.ourLosses')}
                value={checks.killedOurs}
                tone={hostile ? 'danger' : 'default'}
              />
            )}
            {checks.watchlisted.length > 0 && (
              <ValueRow
                label={t('fleets.signups.checks.watchlist')}
                value={checks.watchlisted.join(', ')}
                tone="danger"
              />
            )}
            {checks.standing && (
              <ValueRow
                label={t(`fleets.signups.checks.standing.${checks.standing.owner}`)}
                value={String(checks.standing.standing)}
                tone={checks.standing.standing < 0 ? 'danger' : 'default'}
              />
            )}
          </ValueList>
          <p className="text-xs text-text-dim">{t('fleets.signups.checks.note')}</p>
          {canVet && (
            <Link to="/corp/vetting" className={entityLinkClassName('text-xs')}>
              {t('fleets.signups.checks.requestReview')}
            </Link>
          )}
        </>
      )}
    </div>
  );
}
