import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  CharacterAvatar,
  Eyebrow,
  buttonClassName,
  LoadFailedState,
  RowCaret,
  Spinner,
  StatChip,
  StatChips,
} from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import { Well } from '@/components/ui/Well';
import { useCharacters } from '@/features/character/useCharacters';
import { StandingTag } from '@/features/character/StandingTag';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { CharacterLink, CorporationLink } from '@/features/entities/EntityLink';
import { DAY_MS, formatAge } from '@/lib/age';
import { cx } from '@/lib/cx';
import { formatTenure } from '@/lib/duration';
import { formatIskCompact } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import type { Translate } from '@/lib/translate';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { loadPublicChecks, type OurLoss, type PublicChecks } from './publicChecks';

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
  if (load.status === 'loading') return <Spinner label={t('common.loading')} showLabel />;
  if (load.status === 'failed') return <LoadFailedState onRetry={load.retry} />;
  if (!load.data) return null;
  return <PublicCheckView pilotId={pilotId} name={name} checks={load.data} canVet={canVet} />;
}

type Flag = { key: string; tone: 'danger' | 'warning'; text: string };

const FLAG_ICON_CLASS: Record<Flag['tone'], string> = {
  danger: 'text-danger',
  warning: 'text-warning',
};

function flagsOf(checks: PublicChecks, t: Translate): Flag[] {
  const flags: Flag[] = [];
  const lost = checks.killedOurs?.length ?? 0;
  if (lost > 0)
    flags.push({
      key: 'killedOurs',
      tone: 'danger',
      text: t('fleets.signups.checks.flag.killedOurs', { count: lost }),
    });
  if (checks.watchlisted.length > 0)
    flags.push({
      key: 'watchlist',
      tone: 'danger',
      text: t('fleets.signups.checks.flag.watchlist', { names: checks.watchlisted.join(', ') }),
    });
  if (checks.standing && checks.standing.standing < 0)
    flags.push({
      key: 'standing',
      tone: 'danger',
      text: t(`fleets.signups.checks.flag.standing.${checks.standing.owner}`, {
        value: checks.standing.standing,
      }),
    });
  if (checks.inCorpMs !== null && checks.inCorpMs < NEW_CORP_MS)
    flags.push({
      key: 'newCorp',
      tone: 'warning',
      text: t('fleets.signups.checks.flag.newCorp', {
        tenure: formatTenure(checks.inCorpMs / 1000),
      }),
    });
  return flags;
}

function Verdict({ flags }: { flags: Flag[] }) {
  const { t } = useTranslation();
  if (flags.length === 0)
    return (
      <Well as="p" size="flat" className="flex items-center gap-2">
        <Icon.SeverityClear aria-hidden="true" className="shrink-0 text-success" />
        <span>{t('fleets.signups.checks.clear')}</span>
      </Well>
    );
  const tone = flags.some((flag) => flag.tone === 'danger') ? 'danger' : 'warning';
  return (
    <Well size="flat" tone={tone}>
      <ul className="space-y-1">
        {flags.map((flag) => (
          <li key={flag.key} className="flex items-start gap-2">
            <Icon.Warn
              aria-hidden="true"
              className={cx('mt-0.5 shrink-0', FLAG_ICON_CLASS[flag.tone])}
            />
            <span>{flag.text}</span>
          </li>
        ))}
      </ul>
    </Well>
  );
}

function LossRow({ loss, now }: { loss: OurLoss; now: number }) {
  const { t } = useTranslation();
  const victim = loss.victimName ?? t('fleets.signups.checks.unknown');
  return (
    <li>
      <button
        type="button"
        onClick={() => openKillmail(loss.killmailId)}
        aria-label={t('fleets.signups.checks.openLoss', { name: victim })}
        className={cx(
          'group flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        {loss.victimId !== null && <CharacterAvatar characterId={loss.victimId} size="sm" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate">{victim}</span>
          <span className="block text-xs text-text-dim">{formatAge(now - loss.at, t)}</span>
        </span>
        {loss.value !== null && (
          <span className="text-xs tabular-nums text-isk-neg">
            {t('fleets.signups.checks.lossValue', { value: formatIskCompact(loss.value) })}
          </span>
        )}
        <RowCaret />
      </button>
    </li>
  );
}

export function PublicCheckView({
  pilotId,
  name,
  checks,
  canVet,
}: {
  pilotId: number;
  name: string;
  checks: PublicChecks;
  canVet: boolean;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const flags = flagsOf(checks, t);
  const unknown = t('fleets.signups.checks.unknown');
  const count = (value: number | null) => value ?? unknown;
  const losses = checks.killedOurs ?? [];

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center gap-3">
        <CharacterAvatar characterId={pilotId} size="lg" />
        <div className="min-w-0 space-y-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <CharacterLink id={pilotId} className="truncate text-base font-semibold">
              {name}
            </CharacterLink>
            <StandingTag standing={checks.standing} />
          </span>
          <p className="truncate text-text-dim">
            {checks.corporationId !== null ? (
              <CorporationLink id={checks.corporationId}>
                {checks.corporationName ?? unknown}
              </CorporationLink>
            ) : (
              unknown
            )}
          </p>
          {checks.inCorpMs !== null && (
            <p className="text-xs text-text-dim">
              {t('fleets.signups.checks.tenure', { tenure: formatTenure(checks.inCorpMs / 1000) })}
            </p>
          )}
        </div>
      </div>

      <Verdict flags={flags} />

      <StatChips>
        <StatChip label={t('fleets.signups.checks.kills')} value={count(checks.kills)} />
        <StatChip label={t('fleets.signups.checks.losses')} value={count(checks.losses)} />
        <StatChip
          label={t('fleets.signups.checks.corpsHeading')}
          value={count(checks.recentCorps)}
        />
      </StatChips>

      {losses.length > 0 && (
        <section className="space-y-1.5" aria-labelledby={`our-losses-${pilotId}`}>
          <Eyebrow as="h3" id={`our-losses-${pilotId}`}>
            {t('fleets.signups.checks.ourLossesHeading')}
          </Eyebrow>
          <DividedList as="ul">
            {losses.map((loss) => (
              <LossRow key={loss.killmailId} loss={loss} now={now} />
            ))}
          </DividedList>
        </section>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
        <p className="min-w-0 flex-1 basis-48 text-xs text-text-dim">
          {t('fleets.signups.checks.note')}
        </p>
        {canVet && (
          <Link to="/corp/vetting" className={buttonClassName({ size: 'sm' })}>
            {t('fleets.signups.checks.requestReview')}
          </Link>
        )}
      </div>
    </div>
  );
}
