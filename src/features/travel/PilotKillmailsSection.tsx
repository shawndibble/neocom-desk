import { ExternalLink } from '@/components/ui/ExternalLink';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, LiveNote, TypeIcon, Spinner } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { parseInstant } from '@/engine/esiInstant';
import { groupVictimKills } from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { cx } from '@/lib/cx';
import { useHighlightParam } from '@/lib/useHighlightParam';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { useScrollToRowKey } from '@/lib/useScrollToRowKey';
import { formatIskCompact } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { formatTimestamp } from '@/lib/timestamp';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import {
  characterZkillUrl,
  fetchPilotKillmails,
  PILOT_KILLMAIL_LIMIT,
  type KillmailDetail,
  type KillmailParty,
  type PilotKillmail,
  type PilotKillmailsResult,
} from '@/lib/zkillboard';
import { useTypeLabel, type TypeLabel } from './useTypeLabel';

function nameIds(detail: KillmailDetail | null): number[] {
  const ids: number[] = [];
  if (detail === null) return ids;
  for (const party of [detail.victimParty, detail.finalBlow]) {
    if (party?.characterId != null) ids.push(party.characterId);
    if (party?.corporationId != null) ids.push(party.corporationId);
  }
  if (detail.systemId !== null) ids.push(detail.systemId);
  return ids;
}

function groupPods(entries: readonly PilotKillmail[]): [PilotKillmail, ...PilotKillmail[]][] {
  const losses = entries.map((entry) => ({
    entry,
    time: parseInstant(entry.detail?.time ?? undefined) ?? Number.NaN,
    victim: entry.detail?.victimParty ?? undefined,
  }));
  return groupVictimKills(losses).map(([head, ...pods]) => [
    head.entry,
    ...pods.map((pod) => pod.entry),
  ]);
}

export function PilotKillmailsSection({
  characterId,
  unknown = false,
}: {
  characterId: number;
  unknown?: boolean;
}) {
  const { t } = useTranslation();
  const [result, setResult] = useState<PilotKillmailsResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [names, setNames] = useState<ReadonlyMap<number, string>>(new Map());
  const typeLabel = useTypeLabel();
  const headingId = useId();
  const highlightId = useHighlightParam();
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchPilotKillmails(characterId).then((loaded) => {
      if (!cancelled) setResult(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [characterId, attempt]);

  const entries = result?.ok ? result.entries : [];
  useScrollToRowKey(listRef, highlightId, entries);
  const idKey = [...new Set(entries.flatMap((entry) => nameIds(entry.detail)))].join(',');

  useEffect(() => {
    if (idKey === '') return;
    let cancelled = false;
    void resolveNames(idKey.split(',').map(Number))
      .then((resolved) => {
        if (!cancelled) setNames(resolved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [idKey]);

  const [resultRef, , holdFocus] = useRetryFocus<HTMLElement>(
    result === null ? 'busy' : result.ok ? 'ok' : 'failed',
    characterId
  );

  if (unknown && result !== null && entries.length === 0) return null;
  const title = t('travel.pilot.recent.title');
  return (
    <section
      ref={resultRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="space-y-2 outline-none"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3
          id={headingId}
          className="text-xs font-semibold tracking-widest text-text-dim uppercase"
        >
          {title}
        </h3>
        <ExternalLink href={characterZkillUrl(characterId)} className="text-xs">
          {t('travel.pilot.recent.more')}
        </ExternalLink>
      </div>
      {result === null ? (
        <Spinner size="sm" showLabel label={t('travel.pilot.recent.loading')} className="text-xs" />
      ) : !result.ok ? (
        <div className="flex items-center gap-2 text-xs text-warning">
          <LiveNote as="span">
            {t(zkillFailureKey(result.reason, 'travel.pilot.recent.failed'))}
          </LiveNote>
          <Button
            size="sm"
            onClick={() => {
              holdFocus();
              setResult(null);
              setAttempt((n) => n + 1);
            }}
          >
            {t('travel.pilot.retry')}
          </Button>
        </div>
      ) : entries.length === 0 ? (
        <p className="text-xs text-text-dim">{t('travel.pilot.recent.empty')}</p>
      ) : (
        <ul
          ref={listRef}
          aria-labelledby={headingId}
          className="divide-y divide-line border border-line"
        >
          {groupPods(entries).map(([ship, ...pods]) => (
            <li key={ship.killmailId}>
              {[ship, ...pods].map((entry) => (
                <KillmailRow
                  key={entry.killmailId}
                  entry={entry}
                  names={names}
                  typeLabel={typeLabel}
                  highlighted={entry.killmailId === highlightId}
                  nested={entry !== ship}
                />
              ))}
            </li>
          ))}
        </ul>
      )}
      {result?.ok && entries.length >= PILOT_KILLMAIL_LIMIT ? (
        <p className="text-xs text-text-dim">
          {t('travel.pilot.recent.capped', { count: PILOT_KILLMAIL_LIMIT })}
        </p>
      ) : null}
    </section>
  );
}

interface KillmailRowProps {
  entry: PilotKillmail;
  names: ReadonlyMap<number, string>;
  typeLabel: TypeLabel | null;
  highlighted: boolean;
  nested: boolean;
}

function KillmailRow({ entry, names, typeLabel, highlighted, nested }: KillmailRowProps) {
  const { detail } = entry;
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const dash = '—';

  function partyName(party: KillmailParty | null): string {
    if (party === null) return dash;
    const byId = (id: number | null) => (id === null ? undefined : names.get(id));
    return (
      byId(party.characterId) ??
      byId(party.corporationId) ??
      (party.shipTypeId !== null && typeLabel !== null ? typeLabel(party.shipTypeId) : dash)
    );
  }

  const shipTypeId = detail?.victim.ship_type_id ?? null;
  const other =
    detail === null ? null : entry.side === 'kill' ? detail.victimParty : detail.finalBlow;
  const time = detail?.time ? new Date(detail.time) : null;

  return (
    <div data-row-key={entry.killmailId} className={highlighted ? 'row-pulse' : undefined}>
      <button
        type="button"
        onClick={() => openKillmail(entry.killmailId, entry.hash)}
        className={cx(
          'flex min-h-9 w-full flex-wrap items-center gap-x-3 gap-y-1 py-1.5 pr-2.5 text-left text-sm md:min-h-0',
          nested ? 'pl-8' : 'pl-2.5',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        <span
          className={cx(
            'w-10 text-xs font-semibold uppercase',
            entry.side === 'kill' ? 'text-success' : 'text-danger'
          )}
        >
          {t(entry.side === 'kill' ? 'travel.pilot.recent.kill' : 'travel.pilot.recent.loss')}
        </span>
        <span className="text-xs text-text-dim tabular-nums">
          {time === null || Number.isNaN(time.getTime()) ? dash : formatTimestamp(time, timeZone)}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {shipTypeId !== null && <TypeIcon typeId={shipTypeId} size={32} width={20} height={20} />}
          <span className="text-text">
            {shipTypeId === null || typeLabel === null ? dash : typeLabel(shipTypeId)}
          </span>
        </span>
        <span className="text-text-dim">
          {detail?.systemId == null ? dash : (names.get(detail.systemId) ?? `#${detail.systemId}`)}
        </span>
        <span className="min-w-0 flex-1 truncate max-sm:order-last max-sm:basis-full">
          <span className="text-text-dim">
            {t(
              entry.side === 'kill' ? 'travel.pilot.recent.victim' : 'travel.pilot.recent.finalBlow'
            )}{' '}
          </span>
          <span className="text-text">{partyName(other)}</span>
        </span>
        <span className="text-text tabular-nums">
          {entry.value === null ? dash : formatIskCompact(entry.value)}
        </span>
      </button>
    </div>
  );
}
