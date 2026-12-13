import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  IskInput,
  Modal,
  NativeSelect,
  Panel,
  TextArea,
  TextInput,
} from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { InlineError } from '@/components/ui/InlineError';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { sentShareLinks, type ShareLink } from '@/engine/communities/fleetShareWallet';
import { attendanceRows } from '@/engine/fleets/opView';
import {
  REIMBURSEMENT_LIMITS,
  claimFlags,
  suggestLossAmount,
  type LossClaim,
  type LossClaimState,
  type LossDecision,
} from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { useTypeNames } from '@/features/character/useTypeNames';
import { useOwnWalletJournal } from '@/features/communities/fleetShareWalletLinks';
import {
  PayoutOpenInEvePrompt,
  PayoutShareActions,
} from '@/features/communities/PayoutShareActions';
import { ShareLinkLine } from '@/features/communities/ShareWalletLine';
import { callableErrorReason } from '@/lib/callableError';
import { formatIsk, maskIsk, parseIskAmount } from '@/lib/isk';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useTimeZone } from '@/lib/timeFormat';
import { PilotName } from '../op/parts';
import { formatOpStart } from '../opText';
import { decideClaim, fileLossClaim } from './claimStore';
import { TermsList } from './TermsList';

const STATE_TONE: Record<LossClaimState, PillTone> = {
  pending: 'warning',
  approved: 'accent',
  rejected: 'danger',
  paid: 'success',
};

const FILE_ERRORS = [
  'bad-killmail-link',
  'killmail-not-found',
  'hash-unavailable',
  'not-your-loss',
  'not-on-op',
  'already-claimed',
  'too-many-claims',
  'rate-limited',
  'no-reimbursement',
  'not-run',
  'no-op',
];

const zkillUrl = (killmailId: number) => `https://zkillboard.com/kill/${killmailId}/`;

function ClaimSummary({ claim, shipName }: { claim: LossClaim; shipName: string }) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-dim">
      <ExternalLink href={zkillUrl(claim.killmailId)}>{shipName}</ExternalLink>
      <span>{formatOpStart(claim.killedAt, zone, t)}</span>
      <span className="tabular-nums">
        {claim.valueIsk === null
          ? t('fleets.reimbursement.claim.noValue')
          : t('fleets.reimbursement.claim.lost', { isk: formatIsk(claim.valueIsk) })}
      </span>
    </span>
  );
}

function RejectDialog({
  name,
  onClose,
  onReject,
}: {
  name: string;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const ready = reason.trim() !== '';
  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.reimbursement.claim.rejectTitle', { name })}
      dirty={ready}
      footer={
        <DialogFooter>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            aria-disabled={!ready || undefined}
            onClick={() => {
              if (!ready) return;
              onReject(reason.trim());
              onClose();
            }}
          >
            {t('fleets.reimbursement.claim.reject')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="p-4">
        <Fields variant="stacked">
          <Field label={t('fleets.reimbursement.claim.reason')} htmlFor="reject-reason">
            <TextArea
              id="reject-reason"
              rows={3}
              maxLength={REIMBURSEMENT_LIMITS.reason}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </Fields>
      </div>
    </Modal>
  );
}

function DecideRow({
  op,
  claim,
  decide,
}: {
  op: FleetOp;
  claim: LossClaim;
  decide: (decision: LossDecision) => void;
}) {
  const { t } = useTranslation();
  const suggestion = op.reimbursement ? suggestLossAmount(op.reimbursement, claim) : null;
  const [typed, setTyped] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const amount = typed ?? (suggestion?.kind === 'amount' ? maskIsk(suggestion.isk) : '');
  const isk = Math.floor(parseIskAmount(amount) ?? 0);
  const ready = isk >= 1 && isk <= REIMBURSEMENT_LIMITS.isk;
  const note =
    suggestion?.kind === 'amount'
      ? t(
          suggestion.capped
            ? 'fleets.reimbursement.claim.suggestedCapped'
            : 'fleets.reimbursement.claim.suggested',
          { isk: formatIsk(suggestion.isk) }
        )
      : suggestion?.kind === 'not-covered'
        ? t('fleets.reimbursement.claim.notCovered')
        : t('fleets.reimbursement.claim.enterAmount');
  return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-40 text-xs text-text-dim">{note}</span>
      <IskInput
        size="sm"
        className="w-36"
        aria-label={t('fleets.reimbursement.claim.amountFor', { name: claim.name })}
        value={amount}
        onChange={setTyped}
      />
      <Button
        size="sm"
        variant="primary"
        aria-label={t('fleets.reimbursement.claim.approveNamed', { name: claim.name })}
        aria-disabled={!ready || undefined}
        onClick={() => {
          if (ready) decide({ kind: 'approve', amountIsk: isk });
        }}
      >
        {t('fleets.reimbursement.claim.approve')}
      </Button>
      {claim.state !== 'rejected' && (
        <Button
          size="sm"
          aria-label={t('fleets.reimbursement.claim.rejectNamed', { name: claim.name })}
          onClick={() => setRejecting(true)}
        >
          {t('fleets.reimbursement.claim.reject')}
        </Button>
      )}
      {rejecting && (
        <RejectDialog
          name={claim.name}
          onClose={() => setRejecting(false)}
          onReject={(reason) => decide({ kind: 'reject', reason })}
        />
      )}
    </span>
  );
}

function PayRow({
  claim,
  link,
  decide,
}: {
  claim: LossClaim;
  link: ShareLink | undefined;
  decide: (decision: LossDecision) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  return (
    <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
      <label className={touchCheckboxLabelClassName}>
        <Checkbox
          aria-label={t('communities.payouts.detail.paidToggle', { name: claim.name })}
          checked={claim.state === 'paid'}
          onChange={(event) => decide({ kind: 'paid', paid: event.target.checked })}
        />
      </label>
      <span className="min-w-0 flex-1">
        <span className="block tabular-nums">
          {t('communities.payouts.isk', { isk: formatIsk(claim.amountIsk ?? 0) })}
        </span>
        <span className="block text-xs text-text-dim">
          <ShareLinkLine link={link} />
        </span>
      </span>
      {claim.state === 'approved' && (
        <>
          <Button size="sm" variant="ghost" onClick={() => setEditing((current) => !current)}>
            {t('fleets.reimbursement.claim.change')}
          </Button>
          <PayoutShareActions
            characterId={claim.characterId}
            pilotName={claim.name}
            isk={claim.amountIsk ?? 0}
          />
        </>
      )}
      {editing && claim.state === 'approved' && (
        <ChangeRow claim={claim} decide={decide} onDone={() => setEditing(false)} />
      )}
    </span>
  );
}

function ChangeRow({
  claim,
  decide,
  onDone,
}: {
  claim: LossClaim;
  decide: (decision: LossDecision) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(() => maskIsk(claim.amountIsk ?? 0));
  const [rejecting, setRejecting] = useState(false);
  const isk = Math.floor(parseIskAmount(amount) ?? 0);
  return (
    <span className="flex w-full flex-wrap items-center justify-end gap-2">
      <IskInput
        size="sm"
        className="w-36"
        aria-label={t('fleets.reimbursement.claim.amountFor', { name: claim.name })}
        value={amount}
        onChange={setAmount}
      />
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          if (isk < 1 || isk > REIMBURSEMENT_LIMITS.isk) return;
          decide({ kind: 'approve', amountIsk: isk });
          onDone();
        }}
      >
        {t('fleets.reimbursement.claim.saveAmount')}
      </Button>
      <Button size="sm" onClick={() => setRejecting(true)}>
        {t('fleets.reimbursement.claim.reject')}
      </Button>
      {rejecting && (
        <RejectDialog
          name={claim.name}
          onClose={() => setRejecting(false)}
          onReject={(reason) => decide({ kind: 'reject', reason })}
        />
      )}
    </span>
  );
}

function FileForm({ op, filers }: { op: FleetOp; filers: { id: number; name: string }[] }) {
  const { t } = useTranslation();
  const [link, setLink] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filer = filers.find((f) => f.id === picked) ?? filers[0]!;
  const ready = link.trim() !== '' && !busy;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await fileLossClaim(op.id, filer.id, link.trim());
      setLink('');
    } catch (err) {
      const reason = callableErrorReason(err);
      setError(reason !== null && FILE_ERRORS.includes(reason) ? reason : 'failed');
    }
    setBusy(false);
  };
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void submit();
      }}
    >
      <Fields variant="stacked">
        {filers.length > 1 && (
          <Field label={t('fleets.reimbursement.claim.pilot')} htmlFor="loss-pilot">
            <NativeSelect
              id="loss-pilot"
              value={filer.id}
              onChange={(event) => setPicked(Number(event.target.value))}
            >
              {filers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <Field
          label={t('fleets.reimbursement.claim.link')}
          htmlFor="loss-link"
          note={t('fleets.reimbursement.claim.linkNote')}
        >
          <TextInput
            id="loss-link"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
        </Field>
      </Fields>
      {error && <InlineError>{t(`fleets.reimbursement.error.${error}`)}</InlineError>}
      <Button type="submit" variant="primary" loading={busy} aria-disabled={!ready || undefined}>
        {t('fleets.reimbursement.claim.file')}
      </Button>
    </form>
  );
}

export function ReimbursementPanel({ op }: { op: FleetOp }) {
  const { t } = useTranslation();
  const characters = useCharacters();
  const now = useTicker(MINUTE_MS);
  const [failed, setFailed] = useState(false);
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
  if (!op.reimbursement && claims.length === 0) return null;

  const onOp = new Set([
    ...attendanceRows(op).map((row) => row.characterId),
    ...op.signUps.map((signUp) => signUp.characterId),
  ]);
  const filers =
    op.reimbursement && op.startedAt !== null && op.cancelledAt === null
      ? characters
          .filter((c) => onOp.has(c.characterId))
          .map((c) => ({ id: c.characterId, name: c.name }))
      : [];
  const decide = (claim: LossClaim) => (decision: LossDecision) => {
    setFailed(false);
    void decideClaim(op.id, claim.killmailId, decision).catch(() => setFailed(true));
  };

  return (
    <Panel title={t('fleets.reimbursement.title')}>
      <div className="space-y-4 text-sm">
        {op.reimbursement && <TermsList terms={op.reimbursement} />}
        {failed && <InlineError>{t('fleets.reimbursement.error.decide')}</InlineError>}
        {creator && owed.some((claim) => claim.state === 'approved') && <PayoutOpenInEvePrompt />}
        {claims.length === 0 ? (
          <p className="text-text-dim">{t('fleets.reimbursement.noClaims')}</p>
        ) : (
          <ul aria-label={t('fleets.reimbursement.claims')} className="divide-y divide-line">
            {claims.map((claim) => {
              const shipName = ships.get(claim.shipTypeId) ?? `#${claim.shipTypeId}`;
              return (
                <li key={claim.killmailId} className="space-y-1.5 py-2">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <PilotName characterId={claim.characterId} name={claim.name} />
                    <Pill tone={STATE_TONE[claim.state]}>
                      {t(`fleets.reimbursement.state.${claim.state}`)}
                    </Pill>
                  </span>
                  <ClaimSummary claim={claim} shipName={shipName} />
                  {creator && (
                    <span className="flex flex-wrap gap-1">
                      {claimFlags(op, claim, now).map((flag) => (
                        <Pill key={flag} tone="warning">
                          {t(`fleets.reimbursement.flag.${flag}`)}
                        </Pill>
                      ))}
                    </span>
                  )}
                  {claim.reason !== null && (
                    <p className="text-xs break-words">
                      {t('fleets.reimbursement.claim.because', { reason: claim.reason })}
                    </p>
                  )}
                  {creator && (claim.state === 'pending' || claim.state === 'rejected') && (
                    <DecideRow op={op} claim={claim} decide={decide(claim)} />
                  )}
                  {creator && (claim.state === 'approved' || claim.state === 'paid') && (
                    <PayRow
                      claim={claim}
                      link={links.get(String(claim.killmailId))}
                      decide={decide(claim)}
                    />
                  )}
                  {!creator && claim.amountIsk !== null && (
                    <p className="tabular-nums">
                      {t('communities.payouts.isk', { isk: formatIsk(claim.amountIsk) })}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {filers.length > 0 && <FileForm op={op} filers={filers} />}
      </div>
    </Panel>
  );
}
