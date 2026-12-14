import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  Modal,
  NativeSelect,
  SegmentedControl,
  Spinner,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { Well } from '@/components/ui/Well';
import { roleFor } from '@/engine/fleets/fits';
import {
  FLEET_ROLES,
  type FleetFit,
  type FleetOp,
  type FleetRole,
  type FleetSignUp,
  type FleetSkillReport,
} from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { cx } from '@/lib/cx';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { FitPicker } from './FitPicker';
import { useChosenFit, type ChosenFit, type FitChoice } from './useChosenFit';
import { checkFitSkills, useFleetCatalog, type FleetCatalog } from './fleetFits';
import { joinWaitlist, signUp } from './fleetStore';
import { TermsList } from './reimbursement/TermsList';

async function skillReport(
  op: FleetOp,
  catalog: FleetCatalog,
  characterId: number,
  chosen: ChosenFit
): Promise<FleetSkillReport | null> {
  const doctrine = op.fits.flatMap((fit) => {
    const fitting = catalog.fromEft(fit.eft);
    return fitting ? [{ id: fit.id, fitting }] : [];
  });
  try {
    const missing = await checkFitSkills(characterId, [
      ...doctrine,
      { id: 'chosen', fitting: chosen.fitting },
    ]);
    const mine = missing.get('chosen');
    if (!mine) return null;
    return {
      missing: mine,
      canFlyFitIds: doctrine
        .filter((fit) => missing.get(fit.id)?.length === 0)
        .map((fit) => fit.id),
    };
  } catch {
    return null;
  }
}

function startingChoice(
  previous: Partial<FleetSignUp> | undefined,
  fits: readonly FleetFit[]
): FitChoice {
  const choice: FitChoice = {
    source: fits.length > 0 ? 'doctrine' : 'saved',
    fitId: null,
    savedId: null,
    paste: '',
  };
  if (fits.some((fit) => fit.id === previous?.fitId)) {
    return { ...choice, source: 'doctrine', fitId: previous!.fitId! };
  }
  return previous?.eft ? { ...choice, source: 'paste', paste: previous.eft } : choice;
}

export function FleetShipDialog({
  open,
  onClose,
  op,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  op: FleetOp;
  mode: 'signup' | 'waitlist';
}) {
  return open ? <ShipForm onClose={onClose} op={op} mode={mode} /> : null;
}

function ShipForm({
  onClose,
  op,
  mode,
}: {
  onClose: () => void;
  op: FleetOp;
  mode: 'signup' | 'waitlist';
}) {
  const { t } = useTranslation();
  const characters = useCharacters();
  const active = useActiveCharacter((state) => state.activeCharacterId);
  const [picked, setPicked] = useState<number | null>(null);
  const characterId = picked ?? active;
  const entryIn = (list: readonly Partial<FleetSignUp>[]) =>
    list.find((entry) => entry.characterId === characterId);
  const signedUp = entryIn(op.signUps);
  const queued = entryIn(op.waiting);
  const existing = mode === 'signup' ? signedUp : queued;
  const previous = existing ?? (mode === 'signup' ? queued : signedUp);
  const [answerPick, setAnswer] = useState<'coming' | 'maybe' | null>(null);
  const answer = answerPick ?? signedUp?.answer ?? 'coming';
  const [choicePick, setChoice] = useState<FitChoice | null>(null);
  const choice = choicePick ?? startingChoice(previous, op.fits);
  const [rolePick, setRole] = useState<FleetRole | null>(null);
  const [sharePick, setShare] = useState<boolean | null>(null);
  const share = sharePick ?? previous?.skills !== null;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const catalog = useFleetCatalog();
  const { chosen, saved } = useChosenFit(op, catalog, characterId, choice);
  const hullInOp = chosen && op.fits.some((fit) => fit.shipTypeId === chosen.fitting.shipTypeId);
  const suggestedRole = () => {
    const { shipTypeId } = chosen!.fitting;
    const kept =
      previous?.shipTypeId === shipTypeId && previous.fitId === chosen!.fitId
        ? previous.role
        : undefined;
    const allowed: readonly FleetRole[] = FLEET_ROLES[op.type];
    if (kept && allowed.includes(kept)) return kept;
    const groupId = catalog?.hullOf(shipTypeId)?.groupId;
    return roleFor(op.fits, op.type, shipTypeId, chosen!.fitId, groupId);
  };
  const role = chosen ? (rolePick ?? suggestedRole()) : null;
  const character = characters.find((c) => c.characterId === characterId);
  const ready = chosen !== null && character !== undefined && catalog !== undefined;

  const submit = async () => {
    if (!chosen || !character || !catalog || !role) return;
    setBusy(true);
    setFailed(false);
    try {
      const entry = {
        characterId: character.characterId,
        name: character.name,
        role,
        shipTypeId: chosen.fitting.shipTypeId,
        fitId: chosen.fitId,
        eft: chosen.eft,
        skills: share ? await skillReport(op, catalog, character.characterId, chosen) : null,
        at: existing?.at ?? Date.now(),
      };
      if (mode === 'signup') await signUp(op.id, { ...entry, answer });
      else await joinWaitlist(op.id, entry);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t(mode === 'signup' ? 'fleets.dialog.signUpTitle' : 'fleets.dialog.xUpTitle', {
        name: op.name,
      })}
      footer={
        <DialogFooter>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            loading={busy}
            aria-disabled={!ready || busy || undefined}
            onClick={() => {
              if (ready && !busy) void submit();
            }}
          >
            {t(mode === 'signup' ? 'fleets.dialog.signUp' : 'fleets.dialog.joinWaitlist')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 p-4">
        {op.reimbursement && (
          <Well>
            <p className="mb-1 text-xs text-text-dim">{t('fleets.reimbursement.title')}</p>
            <TermsList terms={op.reimbursement} />
          </Well>
        )}
        <Fields variant="stacked">
          <Field label={t('fleets.dialog.pilot')} htmlFor="fleet-pilot">
            <NativeSelect
              id="fleet-pilot"
              value={characterId ?? ''}
              onChange={(event) => {
                setPicked(Number(event.target.value));
                setAnswer(null);
                setChoice(null);
                setRole(null);
                setShare((pick) => (pick === false ? false : null));
              }}
            >
              {characters.map((c) => (
                <option key={c.characterId} value={c.characterId}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </Fields>
        {mode === 'signup' && (
          <fieldset>
            <legend className="mb-1 text-xs text-text-dim">
              {t('fleets.dialog.areYouComing')}
            </legend>
            <SegmentedControl
              label={t('fleets.dialog.areYouComing')}
              value={answer}
              onChange={setAnswer}
              options={[
                { value: 'coming', label: t('fleets.dialog.coming') },
                { value: 'maybe', label: t('fleets.dialog.maybe') },
              ]}
            />
          </fieldset>
        )}
        {catalog ? (
          <FitPicker
            op={op}
            catalog={catalog}
            characterId={characterId}
            choice={choice}
            onChange={(next) => {
              setChoice(next);
              setRole(null);
            }}
            chosen={chosen}
            saved={saved}
          />
        ) : (
          <Spinner size="sm" label={t('common.loading')} showLabel />
        )}
        {chosen && !hullInOp && role && (
          <Fields variant="stacked">
            <Field label={t('fleets.dialog.role')} htmlFor="fleet-role">
              <NativeSelect
                id="fleet-role"
                value={role}
                onChange={(event) => setRole(event.target.value as FleetRole)}
              >
                {FLEET_ROLES[op.type].map((entry) => (
                  <option key={entry} value={entry}>
                    {t(`fleets.op.role.${entry}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </Fields>
        )}
        <Well size="lg">
          <label className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}>
            <Checkbox checked={share} onChange={(event) => setShare(event.target.checked)} />
            <span>
              {t('fleets.dialog.shareSkills')}
              <span className="block text-xs text-text-dim">
                {t('fleets.dialog.shareSkillsHint')}
              </span>
            </span>
          </label>
        </Well>
        {op.audience.kind !== 'private' && (
          <p className="text-xs text-text-dim">
            {t(share ? 'fleets.dialog.sharesFitAndSkills' : 'fleets.dialog.sharesFit')}
          </p>
        )}
        <p className="text-xs text-text-dim">{t('fleets.dialog.trackedNotice')}</p>
        {failed && <InlineError>{t('fleets.dialog.saveFailed')}</InlineError>}
      </div>
    </Modal>
  );
}
