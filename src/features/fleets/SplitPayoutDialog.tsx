import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  CharacterAvatar,
  Checkbox,
  Field,
  Fields,
  IskInput,
  Modal,
  SegmentedControl,
  TextArea,
  TextInput,
} from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import {
  DEFAULT_HOLD_BACK_PCT,
  MAX_FLEET_SHARES,
  MAX_HOLD_BACK_PCT,
  MAX_PAYOUT_ISK,
  MAX_PAYOUT_NAME_LENGTH,
  holdBackIsk,
  splitIsk,
  type SplitRule,
} from '@/engine/communities/fleetPayouts';
import { payoutPilots } from '@/engine/fleets/payout';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import { usePartyNames } from '@/features/character/usePartyNames';
import { callableErrorReason } from '@/features/communities/callableError';
import { createFleetPayout } from '@/features/communities/fleetPayoutStore';
import { LootPriceFields } from '@/features/communities/LootPriceFields';
import { useLootPricing } from '@/features/communities/useLootPricing';
import { formatIsk, parseIskAmount } from '@/lib/isk';
import { noteFleetPayouts } from './fleetPayoutsSeen';
import { useSavedPayoutDefaults } from './fleetSettings';
import { changeOp } from './fleetStore';

const newRecord = (name: string, totalIsk: number) => ({
  name,
  totalIsk,
  createdAt: Date.now(),
});

export function SplitPayoutDialog({
  open,
  onClose,
  op,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  op: FleetOp;
  onCreated?: (payoutId: string) => void;
}) {
  return open ? <SplitForm onClose={onClose} op={op} onCreated={onCreated} /> : null;
}

function SplitForm({
  onClose,
  op,
  onCreated,
}: {
  onClose: () => void;
  op: FleetOp;
  onCreated: ((payoutId: string) => void) | undefined;
}) {
  const { t } = useTranslation();
  const [loot, setLoot] = useState('');
  const [source, setSource] = useState<'isk' | 'items'>('isk');
  const [items, setItems] = useState('');
  const pricing = useLootPricing(source === 'items' ? items : '');
  const navigate = useNavigate();
  const [name, setName] = useState(() =>
    t('fleets.payouts.split.defaultName', { name: op.name }).slice(0, MAX_PAYOUT_NAME_LENGTH)
  );
  const defaults = useSavedPayoutDefaults();
  const [rulePick, setRule] = useState<SplitRule | null>(null);
  const [holdPick, setHoldText] = useState<string | null>(null);
  const rule = rulePick ?? defaults.rule;
  const holdText = holdPick ?? String(defaults.holdBackPct);
  const [unticked, setUnticked] = useState<ReadonlySet<number>>(new Set());
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pilots = payoutPilots(op);
  const names = usePartyNames(pilots.map((p) => p.characterId));

  const holdParsed = holdText.trim() === '' ? NaN : Number(holdText);
  const holdBackPct = Number.isFinite(holdParsed)
    ? Math.min(MAX_HOLD_BACK_PCT, Math.max(0, Math.round(holdParsed)))
    : DEFAULT_HOLD_BACK_PCT;
  const pile =
    source === 'items'
      ? pricing.pile
      : Math.min(MAX_PAYOUT_ISK, Math.floor(parseIskAmount(loot) ?? 0));
  const ticked = pilots.filter((p) => !unticked.has(p.characterId));
  const isk = splitIsk(
    pile,
    holdBackPct,
    rule,
    ticked.map((p) => p.weight)
  );
  const iskById = new Map(ticked.map((p, i) => [p.characterId, isk[i]!]));
  const tooMany = ticked.length > MAX_FLEET_SHARES;
  const named = ticked.every((p) => names.has(p.characterId));
  const ready = pile > 0 && name.trim() !== '' && ticked.length > 0 && !tooMany && named;

  const create = async () => {
    setBusy(true);
    setError(null);
    const shares = ticked.map((p, i) => ({
      characterId: p.characterId,
      pilotName: names.get(p.characterId)!,
      weight: rule === 'equal' ? 1 : p.weight,
      isk: isk[i]!,
    }));
    const record = newRecord(name.trim(), pile);
    try {
      const communityId = op.audience.kind === 'community' ? op.audience.id : null;
      let payout: FleetOpPayout;
      if (communityId !== null) {
        const { payoutId } = await createFleetPayout(op.characterId, communityId, {
          name: record.name,
          totalIsk: pile,
          holdBackPct,
          rule,
          shares,
        });
        payout = { ...record, id: payoutId, communityId, shares: [] };
      } else {
        payout = {
          ...record,
          id: crypto.randomUUID(),
          communityId: null,
          shares: shares.map(({ characterId, pilotName, isk: amount }) => ({
            characterId,
            pilotName,
            isk: amount,
            paid: characterId === op.characterId,
          })),
        };
      }
      await changeOp(op.id, (current) => ({ payouts: [...(current.payouts ?? []), payout] }));
      await noteFleetPayouts();
      onClose();
      onCreated?.(payout.id);
      void navigate(`/fleets/payouts?${new URLSearchParams({ payout: payout.id })}`);
    } catch (err) {
      setError(
        callableErrorReason(err) === 'too-many-open-payouts'
          ? t('communities.payouts.compose.tooManyOpen')
          : t('communities.payouts.compose.failed')
      );
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title={t('fleets.payouts.split.title')}
      placement="wide"
      dirty={(loot !== '' || items !== '') && !busy}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            aria-disabled={!ready || busy || undefined}
            onClick={() => {
              if (ready && !busy) void create();
            }}
          >
            {t('fleets.payouts.split.create')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 p-4 text-sm">
        <SegmentedControl
          size="sm"
          label={t('fleets.payouts.split.lootAs')}
          value={source}
          onChange={setSource}
          options={[
            { value: 'isk', label: t('fleets.payouts.split.sourceIsk') },
            { value: 'items', label: t('fleets.payouts.split.sourceItems') },
          ]}
        />
        {source === 'isk' ? (
          <Fields variant="stacked">
            <Field label={t('fleets.payouts.split.loot')} htmlFor="split-pile">
              <IskInput id="split-pile" value={loot} onChange={setLoot} />
            </Field>
          </Fields>
        ) : (
          <>
            <Fields variant="stacked">
              <Field label={t('communities.payouts.compose.loot')} htmlFor="split-items">
                <TextArea
                  id="split-items"
                  rows={4}
                  value={items}
                  onChange={(event) => setItems(event.target.value)}
                />
              </Field>
            </Fields>
            <LootPriceFields pricing={pricing} />
          </>
        )}
        <p className="text-xs text-text-dim">
          {t('fleets.payouts.split.summary', {
            name: op.name,
            count: ticked.length,
            pct: holdBackPct,
            isk: formatIsk(holdBackIsk(pile, holdBackPct)),
          })}
        </p>
        {pilots.length === 0 && <p>{t('fleets.payouts.split.noPilots')}</p>}
        {tooMany && (
          <InlineError>
            {t('communities.payouts.compose.tooManyPilots', {
              count: ticked.length,
              max: MAX_FLEET_SHARES,
            })}
          </InlineError>
        )}
        {pilots.length > 0 && (
          <ul
            aria-label={t('fleets.payouts.split.shares')}
            className="divide-y divide-line rounded-xs border border-line"
          >
            {pilots.map((pilot) => {
              const pilotName = names.get(pilot.characterId) ?? `#${pilot.characterId}`;
              const on = !unticked.has(pilot.characterId);
              return (
                <li key={pilot.characterId} className="flex items-center gap-3 px-3 py-1.5">
                  {editing && (
                    <label className={touchCheckboxLabelClassName}>
                      <Checkbox
                        aria-label={t('communities.payouts.compose.include', { name: pilotName })}
                        checked={on}
                        onChange={() =>
                          setUnticked((current) => {
                            const next = new Set(current);
                            if (!next.delete(pilot.characterId)) next.add(pilot.characterId);
                            return next;
                          })
                        }
                      />
                    </label>
                  )}
                  <CharacterAvatar characterId={pilot.characterId} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{pilotName}</span>
                    <span className="block text-xs text-text-dim">
                      {t('fleets.payouts.split.minutes', { count: pilot.minutes })}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {on
                      ? t('communities.payouts.isk', {
                          isk: formatIsk(iskById.get(pilot.characterId) ?? 0),
                        })
                      : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {!editing ? (
          <Button size="sm" onClick={() => setEditing(true)}>
            {t('fleets.payouts.split.change')}
          </Button>
        ) : (
          <div className="space-y-3">
            <Fields variant="stacked">
              <Field label={t('communities.payouts.compose.name')} htmlFor="split-name">
                <TextInput
                  id="split-name"
                  value={name}
                  maxLength={MAX_PAYOUT_NAME_LENGTH}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
            </Fields>
            <div className="flex flex-wrap items-end gap-3">
              <SegmentedControl
                size="sm"
                label={t('communities.payouts.compose.rule')}
                value={rule}
                onChange={setRule}
                options={[
                  { value: 'weighted', label: t('fleets.payouts.split.byMinutes') },
                  { value: 'equal', label: t('communities.payouts.compose.ruleEqual') },
                ]}
              />
              <label className="space-y-1">
                <span className="block text-xs text-text-dim">
                  {t('communities.payouts.compose.holdBack')}
                </span>
                <TextInput
                  size="sm"
                  inputMode="numeric"
                  className="w-20 text-right"
                  value={holdText}
                  onChange={(event) => setHoldText(event.target.value)}
                  onBlur={() => setHoldText(String(holdBackPct))}
                />
              </label>
            </div>
          </div>
        )}
        {error && <InlineError>{error}</InlineError>}
      </div>
    </Modal>
  );
}
