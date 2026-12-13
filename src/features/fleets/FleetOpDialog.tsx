import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  Modal,
  NativeSelect,
  Radio,
  Spinner,
  TextArea,
  TextInput,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { FieldError } from '@/components/ui/FieldError';
import { InlineError } from '@/components/ui/InlineError';
import { fitsNeedingRole } from '@/engine/fleets/fits';
import { startTooOld } from '@/engine/fleets/startTime';
import type { FleetOpRecord } from '@/engine/fleets/sync';
import { useCurrentSystem } from '@/features/route/currentSystem';
import { useSystemName } from '@/features/route/useSolarSystems';
import {
  FLEET_CAP,
  FLEET_OP_LIMITS,
  FLEET_ROLES,
  ownedByCorpOrCommunity,
  reimbursesAudience,
  type FleetAudience,
  type FleetAudienceKind,
  type FleetOp,
  type FleetOpType,
} from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { MINUTE_MS } from '@/lib/age';
import { cx } from '@/lib/cx';
import { useTicker } from '@/lib/ticker';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { CalendarEventLink } from './CalendarEventLink';
import { DoctrineFitPicker } from './DoctrineFitPicker';
import { useFleetCatalog } from './fleetFits';
import { changeOp, createOp, privateDraft, type FleetOpDraft } from './fleetStore';
import { CorpSrpNote } from './reimbursement/FleetSettingsForm';
import { ReimbursementField } from './reimbursement/ReimbursementField';
import { useReimbursementChoice } from './reimbursement/useReimbursementChoice';
import { StartTimeField } from './StartTimeField';
import { useFleetAudiences, type FleetAudienceChoices } from './useFleetAudiences';

const OP_TYPES: readonly FleetOpType[] = ['combat', 'mining', 'hauling', 'other'];

interface FleetOpDialogProps {
  open: boolean;
  onClose: () => void;
  op?: FleetOp;
  initial?: Partial<FleetOpDraft>;
  onSaved?: (opId: string) => void;
}

export function FleetOpDialog({ open, ...props }: FleetOpDialogProps) {
  return open ? <OpForm {...props} /> : null;
}

function startingDraft(op: FleetOp | undefined, initial: Partial<FleetOpDraft> | undefined) {
  const now = Date.now() - (Date.now() % MINUTE_MS);
  const base: FleetOpDraft = {
    ...privateDraft('', now),
    type: 'combat',
    takesSignUps: true,
    hasWaitlist: true,
  };
  if (!op) return { ...base, ...initial };
  return {
    name: op.name,
    type: op.type,
    audience: op.audience,
    startsAt: op.startsAt,
    formUp: op.formUp,
    briefing: op.briefing,
    calendarEventId: op.calendarEventId,
    fits: op.fits,
    takesSignUps: op.takesSignUps,
    hasWaitlist: op.hasWaitlist,
    pilotLimit: op.pilotLimit,
    reimbursement: op.reimbursement,
    ...initial,
  };
}

function AudiencePicker({
  value,
  choices,
  locked,
  onChange,
}: {
  value: FleetAudience;
  choices: FleetAudienceChoices | undefined;
  locked: boolean;
  onChange: (next: FleetAudience) => void;
}) {
  const { t } = useTranslation();
  const same = (kind: FleetAudienceKind) => (value.kind === kind ? value : null);
  const communities = choices?.communities ?? [];
  const corp = same('corp') ?? choices?.corp;
  const alliance = choices?.alliance ?? same('alliance');
  const community = same('community') ?? communities[0] ?? null;
  const options: { kind: FleetAudienceKind; audience: FleetAudience; hint: string }[] = [
    {
      kind: 'private',
      audience: { kind: 'private', id: null, name: '' },
      hint: t('fleets.dialog.audienceHint.private'),
    },
    ...(community
      ? [
          {
            kind: 'community' as const,
            audience: community,
            hint: t('fleets.dialog.audienceHint.community'),
          },
        ]
      : []),
    ...(corp
      ? [
          {
            kind: 'corp' as const,
            audience: corp,
            hint: t('fleets.dialog.audienceHint.named', { name: corp.name }),
          },
        ]
      : []),
    ...(alliance
      ? [
          {
            kind: 'alliance' as const,
            audience: alliance,
            hint: t('fleets.dialog.audienceHint.named', { name: alliance.name }),
          },
        ]
      : []),
    {
      kind: 'link',
      audience: { kind: 'link', id: null, name: '' },
      hint: t('fleets.dialog.audienceHint.link'),
    },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs text-text-dim">{t('fleets.dialog.whoCanSee')}</legend>
      {options.map(({ kind, audience, hint }) => (
        <div key={kind} className="space-y-1">
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Radio
              name="audience"
              checked={value.kind === kind}
              disabled={locked && value.kind !== kind}
              onChange={() => onChange(audience)}
            />
            <span>
              {t(`fleets.dialog.audience.${kind}`)}
              <span className="block text-xs text-text-dim">{hint}</span>
            </span>
          </label>
          {kind === 'community' && value.kind === 'community' && (
            <div className="pl-6">
              <NativeSelect
                aria-label={t('fleets.dialog.community')}
                value={value.id ?? ''}
                disabled={locked}
                onChange={(event) => {
                  const next = communities.find((c) => c.id === event.target.value);
                  if (next) onChange(next);
                }}
              >
                {!communities.some((c) => c.id === value.id) && (
                  <option value={value.id ?? ''}>{value.name}</option>
                )}
                {communities.map((c) => (
                  <option key={c.id} value={c.id ?? ''}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
        </div>
      ))}
      {locked && <p className="text-xs text-text-dim">{t('fleets.dialog.audienceFixed')}</p>}
    </fieldset>
  );
}

function OpForm({ onClose, op, initial, onSaved }: Omit<FleetOpDialogProps, 'open'>) {
  const { t } = useTranslation();
  const characters = useCharacters();
  const active = useActiveCharacter((state) => state.activeCharacterId);
  const characterId = op?.characterId ?? active;
  const [draft, setDraft] = useState<FleetOpDraft>(() => startingDraft(op, initial));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(draft.fits.map((fit) => fit.id))
  );
  const [limit, setLimit] = useState(String(draft.pilotLimit));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const catalog = useFleetCatalog();
  const audiences = useFleetAudiences(characterId);
  const reimbursement = useReimbursementChoice(op);
  const reimburses = reimbursesAudience(draft.audience);
  const shared = (op as FleetOpRecord | undefined)?.server !== undefined;
  const audienceLocked = shared && ownedByCorpOrCommunity(op!.audience);
  const set = (change: Partial<FleetOpDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setDirty(true);
  };
  const creator = characters.find((c) => c.characterId === characterId);
  const limitValue = Number(limit);
  const limitValid = Number.isInteger(limitValue) && limitValue >= 1 && limitValue <= FLEET_CAP;
  const now = useTicker(MINUTE_MS / 4);
  const past = startTooOld(draft.startsAt, now, op?.startsAt);
  const current = useCurrentSystem();
  const here = useSystemName(op ? null : current.systemId);
  const [formUpEdited, setFormUpEdited] = useState(false);
  const formUp = formUpEdited ? draft.formUp : draft.formUp || (here ?? '');
  const blocker = [
    draft.name.trim() === '' && 'name',
    past && 'past',
    fitsNeedingRole(draft.fits, chosen, draft.type).length > 0 && 'role',
    !limitValid && 'limit',
    !op && !creator && 'pilot',
  ].find((reason) => reason !== false);
  const ready = blocker === undefined;

  const submit = async () => {
    setBusy(true);
    setFailed(false);
    const next: FleetOpDraft = {
      ...draft,
      name: draft.name.trim(),
      formUp,
      pilotLimit: limitValue,
      fits: draft.fits.filter((fit) => chosen.has(fit.id)),
      reimbursement: reimburses ? reimbursement.terms() : null,
    };
    try {
      if (reimburses) await reimbursement.remember();
      let id: string;
      if (op) {
        await changeOp(op.id, () => next);
        id = op.id;
      } else {
        id = await createOp(next, { characterId: creator!.characterId, name: creator!.name });
      }
      onSaved?.(id);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const toggle = (key: 'takesSignUps' | 'hasWaitlist', label: string, hint: string) => (
    <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
      <Checkbox checked={draft[key]} onChange={(event) => set({ [key]: event.target.checked })} />
      <span>
        {label}
        <span className="block text-xs text-text-dim">{hint}</span>
      </span>
    </label>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t(op ? 'fleets.dialog.editTitle' : 'fleets.dialog.newTitle')}
      placement="medium"
      dirty={dirty && !busy}
      footer={
        <DialogFooter className="flex-wrap items-center">
          {blocker && (
            <p id="op-blocked" className="mr-auto text-xs text-warning">
              {t(`fleets.dialog.blocked.${blocker}`)}
            </p>
          )}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            loading={busy}
            aria-disabled={!ready || busy || undefined}
            aria-describedby={blocker ? 'op-blocked' : undefined}
            onClick={() => {
              if (ready && !busy) void submit();
            }}
          >
            {t(op ? 'fleets.dialog.save' : 'fleets.dialog.create')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <div className="space-y-4">
          <Fields variant="stacked">
            <Field label={t('fleets.dialog.name')} htmlFor="op-name">
              <TextInput
                id="op-name"
                value={draft.name}
                maxLength={60}
                placeholder={t('fleets.dialog.namePlaceholder')}
                onChange={(event) => set({ name: event.target.value })}
              />
            </Field>
            <Field
              label={t('fleets.dialog.type')}
              htmlFor="op-type"
              note={t('fleets.dialog.roles', {
                roles: FLEET_ROLES[draft.type].map((r) => t(`fleets.op.role.${r}`)).join(', '),
              })}
            >
              <NativeSelect
                id="op-type"
                value={draft.type}
                onChange={(event) => set({ type: event.target.value as FleetOpType })}
              >
                {OP_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`fleets.op.type.${type}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </Fields>
          <div className="space-y-1">
            <StartTimeField value={draft.startsAt} onChange={(startsAt) => set({ startsAt })} />
            {past && (
              <FieldError id="op-start-error" className="block text-xs">
                {t('fleets.dialog.startPast')}
              </FieldError>
            )}
          </div>
          <CalendarEventLink
            characterId={characterId}
            value={draft.calendarEventId}
            onPick={(event) =>
              set(
                event
                  ? {
                      calendarEventId: event.event_id,
                      startsAt: Date.parse(event.event_date),
                      name: draft.name || event.title,
                    }
                  : { calendarEventId: null }
              )
            }
          />
          <Fields variant="stacked">
            <Field label={t('fleets.dialog.formUp')} htmlFor="op-formup">
              <TextInput
                id="op-formup"
                value={formUp}
                maxLength={FLEET_OP_LIMITS.formUp}
                placeholder={t('fleets.dialog.formUpPlaceholder')}
                onChange={(event) => {
                  setFormUpEdited(true);
                  set({ formUp: event.target.value });
                }}
              />
            </Field>
            <Field label={t('fleets.dialog.briefing')} htmlFor="op-brief">
              <TextArea
                id="op-brief"
                rows={3}
                value={draft.briefing}
                maxLength={FLEET_OP_LIMITS.briefing}
                onChange={(event) => set({ briefing: event.target.value })}
              />
            </Field>
          </Fields>
          {catalog ? (
            <DoctrineFitPicker
              characterId={characterId}
              catalog={catalog}
              type={draft.type}
              fits={draft.fits}
              chosen={chosen}
              onChange={(fits, next) => {
                set({ fits });
                setChosen(next);
              }}
            />
          ) : (
            <Spinner size="sm" label={t('common.loading')} showLabel />
          )}
        </div>
        <div className="space-y-4">
          <AudiencePicker
            value={draft.audience}
            choices={audiences}
            locked={audienceLocked}
            onChange={(audience) => set({ audience })}
          />
          {reimburses && (
            <ReimbursementField choice={reimbursement} onChange={() => setDirty(true)} />
          )}
          {draft.audience.kind === 'corp' && <CorpSrpNote />}
          {toggle(
            'takesSignUps',
            t('fleets.dialog.takeSignUps'),
            t('fleets.dialog.takeSignUpsHint')
          )}
          {toggle('hasWaitlist', t('fleets.dialog.waitlist'), t('fleets.dialog.waitlistHint'))}
          <Fields variant="stacked">
            <Field
              label={t('fleets.dialog.limit')}
              htmlFor="op-limit"
              note={t('fleets.dialog.limitNote', { max: FLEET_CAP })}
            >
              <TextInput
                id="op-limit"
                inputMode="numeric"
                value={limit}
                aria-invalid={!limitValid || undefined}
                onChange={(event) => {
                  setLimit(event.target.value);
                  setDirty(true);
                }}
                className="w-24"
              />
            </Field>
          </Fields>
          {failed && <InlineError>{t('fleets.dialog.saveFailed')}</InlineError>}
        </div>
      </div>
    </Modal>
  );
}
