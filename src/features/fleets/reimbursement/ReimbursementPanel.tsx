import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { sentShareLinks } from '@/engine/communities/fleetShareWallet';
import {
  claimWindowClosed,
  pilotSeen,
  type LossClaim,
  type LossDecision,
} from '@/engine/fleets/reimbursement';
import { reimbursesAudience, trackingGapsOf, type FleetOp } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { useTypeNames } from '@/features/character/useTypeNames';
import { useOwnWalletJournal } from '@/features/communities/fleetShareWalletLinks';
import { PayoutOpenInEvePrompt } from '@/features/communities/PayoutShareActions';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { AddClaimForm, ChooseTerms, FileForm } from './ClaimForms';
import { ClaimRow } from './ClaimRow';
import { decideClaim } from './claimStore';
import { TermsList } from './TermsList';

const mayClaimUnseen = (op: FleetOp, characterId: number) =>
  op.audience.kind === 'community' ||
  [...op.signUps, ...op.waiting].some((entry) => entry.characterId === characterId);

export function ReimbursementPanel({ op, compact = false }: { op: FleetOp; compact?: boolean }) {
  const { t } = useTranslation();
  const characters = useCharacters();
  const now = useTicker(MINUTE_MS);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const mine = useMemo(() => new Set(characters.map((c) => c.characterId)), [characters]);
  const creator = mine.has(op.characterId);
  const claims = useMemo(
    () =>
      (op.claims ?? [])
        .filter((claim) => creator || mine.has(claim.characterId))
        .sort((a, b) => a.filedAt - b.filedAt),
    [op.claims, creator, mine]
  );
  const ships = useTypeNames(claims.map((claim) => claim.shipTypeId));
  const owed = useMemo(
    () => claims.filter((claim) => claim.state === 'approved' || claim.state === 'paid'),
    [claims]
  );
  const journal = useOwnWalletJournal(op.characterId, creator && owed.length > 0);
  const links = useMemo(
    () =>
      sentShareLinks(
        {
          from: Math.min(...owed.map((claim) => claim.decidedAt ?? claim.filedAt)),
          until: now + DAY_MS,
        },
        op.characterId,
        owed.map((claim) => ({
          id: String(claim.killmailId),
          characterId: claim.characterId,
          isk: claim.amountIsk ?? 0,
        })),
        journal ?? []
      ),
    [owed, now, op.characterId, journal]
  );
  const happened = op.startedAt !== null || op.startsAt <= now;
  const manages = creator && reimbursesAudience(op.audience) && happened;
  if (!op.reimbursement && claims.length === 0 && !manages) return null;

  const terms = op.reimbursement;
  const takesClaims = !creator && !!terms && op.startedAt !== null;
  const closed = takesClaims && claimWindowClosed(op, terms.windowDays, now);
  const gapped = takesClaims && trackingGapsOf(op, now).length > 0;
  const filers =
    takesClaims && !closed
      ? characters
          .filter(
            (c) =>
              pilotSeen(op.attendance, c.characterId) ||
              (gapped && mayClaimUnseen(op, c.characterId))
          )
          .map((c) => ({ id: c.characterId, name: c.name }))
      : [];
  const decide = (claim: LossClaim) => (decision: LossDecision) => {
    setFailed(false);
    void decideClaim(op.id, claim.killmailId, decision).catch(() => setFailed(true));
  };

  return (
    <Panel title={t('fleets.reimbursement.title')}>
      <div className="space-y-4 text-sm">
        {terms && <TermsList terms={terms} inline={compact} />}
        {failed && <InlineError>{t('fleets.reimbursement.error.decide')}</InlineError>}
        {creator && owed.some((claim) => claim.state === 'approved') && <PayoutOpenInEvePrompt />}
        {claims.length === 0 ? (
          <p className="text-text-dim">{t('fleets.reimbursement.noClaims')}</p>
        ) : (
          <ul aria-label={t('fleets.reimbursement.claims')} className="divide-y divide-line">
            {claims.map((claim) => (
              <ClaimRow
                key={claim.killmailId}
                op={op}
                claim={claim}
                creator={creator}
                now={now}
                shipName={ships.get(claim.shipTypeId) ?? `#${claim.shipTypeId}`}
                link={links.get(String(claim.killmailId))}
                decide={decide(claim)}
                open={openId === claim.killmailId}
                onOpen={() => setOpenId(claim.killmailId)}
                onClose={() => setOpenId(null)}
              />
            ))}
          </ul>
        )}
        {filers.length > 0 && <FileForm op={op} filers={filers} />}
        {takesClaims && filers.length === 0 && (
          <p className="text-text-dim">
            {closed
              ? t('fleets.reimbursement.windowClosed', { count: terms.windowDays })
              : t('fleets.reimbursement.notSeen')}
          </p>
        )}
        {manages &&
          (terms ? (
            <AddClaimForm op={op} onAdded={(claim) => setOpenId(claim.killmailId)} />
          ) : (
            <ChooseTerms op={op} />
          ))}
      </div>
    </Panel>
  );
}
