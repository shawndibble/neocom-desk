import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, NativeSelect, TextInput } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import type { LossClaim } from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { callableErrorReason } from '@/lib/callableError';
import { changeOp } from '../fleetStore';
import { useFleetCatalog } from '../fleetFits';
import { useFleetClock } from '../op/useFleetClock';
import { useLossChoices } from './useLossChoices';
import { addLossClaim, fileLossClaim } from './claimStore';
import { ReimbursementField } from './ReimbursementField';
import { useReimbursementChoice } from './useReimbursementChoice';

const FILE_ERRORS = [
  'bad-killmail-link',
  'killmail-not-found',
  'hash-unavailable',
  'not-your-loss',
  'not-on-op',
  'outside-op',
  'outside-window',
  'no-pilot',
  'not-yours',
  'already-claimed',
  'too-many-claims',
  'rate-limited',
  'no-reimbursement',
  'not-run',
  'no-op',
];

function KillmailForm({
  note,
  action,
  send,
  children,
  choices = [],
}: {
  note: string;
  action: string;
  send: (link: string) => Promise<LossClaim>;
  children?: React.ReactNode;
  choices?: { value: string; label: string }[];
}) {
  const { t } = useTranslation();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = link.trim() !== '' && !busy;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await send(link.trim());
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
        {children}
        {choices.length > 0 && (
          <Field label={t('fleets.reimbursement.claim.recent')} htmlFor="loss-recent">
            <NativeSelect
              id="loss-recent"
              value={choices.some((c) => c.value === link) ? link : ''}
              onChange={(event) => setLink(event.target.value)}
            >
              <option value="">{t('fleets.reimbursement.claim.recentNone')}</option>
              {choices.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <Field label={t('fleets.reimbursement.claim.link')} htmlFor="loss-link" note={note}>
          <TextInput
            id="loss-link"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
        </Field>
      </Fields>
      {error && <InlineError>{t(`fleets.reimbursement.error.${error}`)}</InlineError>}
      <Button type="submit" loading={busy} aria-disabled={!ready || undefined}>
        {action}
      </Button>
    </form>
  );
}

export function FileForm({ op, filers }: { op: FleetOp; filers: { id: number; name: string }[] }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const filer = filers.find((f) => f.id === picked) ?? filers[0]!;
  const catalog = useFleetCatalog();
  const clock = useFleetClock();
  const { choices } = useLossChoices(op, filer.id);
  return (
    <KillmailForm
      choices={choices.map((c) => ({
        value: c.link,
        label: t('fleets.reimbursement.claim.recentRow', {
          ship: catalog?.typeName(c.hullTypeId) ?? '',
          when: clock.when(c.killedAt),
        }),
      }))}
      note={t('fleets.reimbursement.claim.linkNote', { count: op.reimbursement?.windowDays ?? 0 })}
      action={t('fleets.reimbursement.claim.file')}
      send={(link) => fileLossClaim(op.id, filer.id, link)}
    >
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
    </KillmailForm>
  );
}

export function AddClaimForm({
  op,
  onAdded,
}: {
  op: FleetOp;
  onAdded: (claim: LossClaim) => void;
}) {
  const { t } = useTranslation();
  return (
    <KillmailForm
      note={t('fleets.reimbursement.claim.addNote')}
      action={t('fleets.reimbursement.claim.add')}
      send={async (link) => {
        const claim = await addLossClaim(op.id, link);
        onAdded(claim);
        return claim;
      }}
    />
  );
}

export function ChooseTerms({ op }: { op: FleetOp }) {
  const { t } = useTranslation();
  const choice = useReimbursementChoice(op);
  const terms = choice.terms();
  return (
    <div className="space-y-2">
      <p className="text-text-dim">{t('fleets.reimbursement.chooseFirst')}</p>
      <ReimbursementField choice={choice} onChange={() => undefined} />
      <Button
        aria-disabled={!terms || undefined}
        onClick={() => {
          if (!terms) return;
          void choice.remember();
          void changeOp(op.id, () => ({ reimbursement: terms }));
        }}
      >
        {t('fleets.reimbursement.useSet')}
      </Button>
    </div>
  );
}
