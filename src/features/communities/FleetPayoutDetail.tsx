import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { InlineError } from '@/components/ui/InlineError';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  NeedsConnection,
  ProgressBar,
  SlideOver,
  Spinner,
} from '@/components/ui';
import { inlineLinkClassName, touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import {
  fleetPayoutProgress,
  holdBackIsk,
  type FleetPayout,
  type FleetShare,
} from '@/engine/communities/fleetPayouts';
import {
  autoTickKey,
  receivedShareEntry,
  sentShareLinks,
  type LinkWindow,
  type ShareLink,
  type ShareWalletEntry,
} from '@/engine/communities/fleetShareWallet';
import { highlightHref } from '@/lib/highlightParam';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';
import { characterIdForUid } from '@/sync/uid';
import { formatIsk } from '@/lib/isk';
import { Well } from '@/components/ui/Well';
import { loadFleetShares, removeFleetPayout, setFleetShareDone } from './fleetPayoutStore';
import {
  rememberTouchedShares,
  useAutoTickShares,
  useOwnWalletJournal,
} from './fleetShareWalletLinks';
import { formatLeft, formatShortAge } from './requestFormat';
import { useMyFleetShare } from './useMyFleetShare';

const NO_LINKS: ReadonlyMap<string, ShareLink> = new Map();

function WalletEntryLink({
  entry,
  labelKey,
}: {
  entry: ShareWalletEntry;
  labelKey: 'communities.payouts.detail.sentInGame' | 'communities.payouts.detail.received';
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  return (
    <Link
      to={highlightHref('/wallet/journal', entry.journalEntryId)}
      className={inlineLinkClassName}
    >
      {t(labelKey, { when: formatTimestamp(new Date(entry.date), timeZone) })}
    </Link>
  );
}

function ShareLinkLine({ link }: { link: ShareLink | undefined }) {
  const { t } = useTranslation();
  if (!link) return null;
  if (link.kind === 'kept') return <span>{t('communities.payouts.detail.kept')}</span>;
  return <WalletEntryLink entry={link} labelKey="communities.payouts.detail.sentInGame" />;
}

function MemberView({
  payout,
  journalWindow,
  characterId,
  communityId,
}: {
  payout: FleetPayout;
  journalWindow: LinkWindow;
  characterId: number;
  communityId: string;
}) {
  const { t } = useTranslation();
  const mine = useMyFleetShare(characterId, communityId, payout.id);
  const journal = useOwnWalletJournal(characterId, true);
  const share = mine.status === 'ready' ? mine.share : null;
  const received =
    share && journal
      ? receivedShareEntry(journalWindow, characterIdForUid(payout.ownerUid), share, journal)
      : null;
  if (mine.status === 'loading') {
    return <Spinner size="sm" label={t('communities.payouts.myShareLoading')} />;
  }
  if (mine.status === 'failed') {
    return <InlineError>{t('communities.payouts.myShareFailed')}</InlineError>;
  }
  if (!share) return <p className="text-text-dim">{t('communities.payouts.detail.noShare')}</p>;
  const paid = share.paid || received !== null;
  return (
    <Well size="lg" className="space-y-2">
      <p className="text-text-dim">
        {t('communities.payouts.detail.yourPilot', { name: share.pilotName })}
      </p>
      <p className="text-base font-medium tabular-nums">
        {t('communities.payouts.isk', { isk: formatIsk(share.isk) })}
      </p>
      <Pill tone={paid ? 'success' : 'neutral'}>
        {t(paid ? 'communities.payouts.youPaid' : 'communities.payouts.youUnpaid')}
      </Pill>
      {received && (
        <p className="text-xs">
          <WalletEntryLink entry={received} labelKey="communities.payouts.detail.received" />
        </p>
      )}
    </Well>
  );
}

export function FleetPayoutDetail({
  payout,
  journalWindow,
  mine,
  now,
  characterId,
  communityId,
  onClose,
  onChanged,
  onRemove,
}: {
  payout: FleetPayout;
  journalWindow: LinkWindow;
  mine: boolean;
  now: number;
  characterId: number;
  communityId: string;
  onClose: () => void;
  onChanged: () => void;
  onRemove: (removal: { message: string; commit: () => Promise<void> }) => void;
}) {
  const { t } = useTranslation();
  const [shares, setShares] = useState<FleetShare[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readShares = useCallback(
    () =>
      loadFleetShares(characterId, communityId, payout.id).then(
        (loaded) => {
          setShares(loaded);
          setFailed(false);
        },
        () => setFailed(true)
      ),
    [characterId, communityId, payout.id]
  );
  useEffect(() => {
    if (mine) void readShares();
  }, [mine, readShares]);

  const journal = useOwnWalletJournal(characterId, mine);
  const { from, until } = journalWindow;
  const links = useMemo(
    () =>
      shares
        ? sentShareLinks({ from, until }, characterIdForUid(payout.ownerUid), shares, journal ?? [])
        : NO_LINKS,
    [shares, journal, from, until, payout.ownerUid]
  );
  useAutoTickShares({
    characterId,
    communityId,
    payoutId: payout.id,
    shares,
    links,
    onTicked: () => {
      void readShares();
      onChanged();
    },
    onFailed: () => setError(t('communities.payouts.detail.setFailed')),
  });

  const toggle = async (share: FleetShare, paid: boolean) => {
    setBusyId(share.id);
    setError(null);
    try {
      await setFleetShareDone(characterId, communityId, payout.id, share.id, paid);
      await rememberTouchedShares([autoTickKey(payout.id, share.id)]);
      await readShares();
      onChanged();
    } catch {
      setError(t('communities.payouts.detail.setFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const progress = fleetPayoutProgress(payout);
  const paidLabel = t('communities.payouts.paidOf', { paid: progress.paid, total: progress.total });
  const rule = t(
    payout.rule === 'equal'
      ? 'communities.payouts.detail.ruleEqual'
      : 'communities.payouts.detail.ruleWeighted'
  );
  const facts: [string, string][] = [
    [
      t('communities.payouts.detail.total'),
      t('communities.payouts.isk', { isk: formatIsk(payout.totalIsk) }),
    ],
    [
      t('communities.payouts.detail.holdBack', { pct: payout.holdBackPct }),
      t('communities.payouts.isk', {
        isk: formatIsk(holdBackIsk(payout.totalIsk, payout.holdBackPct)),
      }),
    ],
    [t('communities.payouts.detail.rule'), rule],
  ];

  return (
    <SlideOver
      open
      onClose={onClose}
      contentKey={payout.id}
      title={payout.name}
      subtitle={[
        mine
          ? t('communities.payouts.you')
          : t('communities.payouts.boss', { name: payout.ownerName }),
        formatShortAge(now - payout.createdAt, t),
        formatLeft(payout.expiresAt, now, t),
      ].join(' · ')}
    >
      <div className="space-y-3 text-sm">
        {!mine ? (
          <MemberView
            payout={payout}
            journalWindow={journalWindow}
            characterId={characterId}
            communityId={communityId}
          />
        ) : (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-text-dim">{label}</dt>
                  <dd className="text-right tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="space-y-1">
              <p className="text-xs text-text-dim">{paidLabel}</p>
              <ProgressBar
                label={paidLabel}
                value={progress.paid}
                max={Math.max(1, progress.total)}
              />
            </div>
            {error && <InlineError>{error}</InlineError>}
            {failed && <InlineError>{t('communities.payouts.detail.loadFailed')}</InlineError>}
            {shares === null && !failed && <Spinner size="sm" label={t('communities.loading')} />}
            {shares && (
              <ul
                aria-label={t('communities.payouts.detail.sharesLabel')}
                className="divide-y divide-line rounded-xs border border-line"
              >
                {shares.map((share) => (
                  <li key={share.id} className="flex items-center gap-3 px-3 py-1.5">
                    <label className={touchCheckboxLabelClassName}>
                      <Checkbox
                        aria-label={t('communities.payouts.detail.paidToggle', {
                          name: share.pilotName,
                        })}
                        checked={share.paid}
                        disabled={busyId !== null}
                        onChange={(e) => void toggle(share, e.target.checked)}
                      />
                    </label>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{share.pilotName}</span>
                      <span className="flex flex-wrap items-center gap-1 text-xs text-text-dim">
                        {share.memberUid !== null && (
                          <Pill>{t('communities.payouts.detail.member')}</Pill>
                        )}
                        {share.characterId === null && (
                          <span>{t('communities.payouts.detail.typedName')}</span>
                        )}
                        {payout.rule === 'weighted' && (
                          <span>
                            {t('communities.payouts.detail.weight', { weight: share.weight })}
                          </span>
                        )}
                        <ShareLinkLine link={links.get(share.id)} />
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {t('communities.payouts.isk', { isk: formatIsk(share.isk) })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end">
              <NeedsConnection>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    onRemove({
                      message: t('communities.payouts.detail.removed', { name: payout.name }),
                      commit: () => removeFleetPayout(characterId, communityId, payout.id),
                    })
                  }
                >
                  {t('communities.payouts.detail.remove')}
                </Button>
              </NeedsConnection>
            </div>
          </>
        )}
      </div>
    </SlideOver>
  );
}
